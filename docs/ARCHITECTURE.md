# Architecture

How FieldOps is put together, for someone about to change it. The README has the short version, the ADRs in [docs/adr/](adr/README.md) say why each choice was made, and [API.md](API.md) lists every endpoint.

## Overview

```mermaid
flowchart LR
  browser["Browser<br/>React SPA"]
  subgraph vercel["Vercel"]
    spa["Static web app<br/>apps/web"]
    rewrite["/api/* rewrite"]
  end
  subgraph render["Render"]
    api["Express 5 API<br/>apps/api"]
  end
  neon[("Neon<br/>PostgreSQL")]
  shared["packages/shared<br/>Zod contract"]

  browser --> spa
  browser -- "same-origin /api" --> rewrite --> api
  api -- Prisma --> neon
  shared -. "types + validation" .-> spa
  shared -. "types + validation" .-> api
```

Three workspaces in one npm monorepo (ADR-002):

- **`packages/shared`** is the contract: Zod schemas for every request and response, the types inferred from them, and the work order status machine. Both apps import it as TypeScript source, so a contract change that breaks either side fails the typecheck (ADR-004).
- **`apps/api`** is an Express 5 API with Prisma on PostgreSQL. It validates input with the shared schemas and answers in their shapes.
- **`apps/web`** is a Vite + React SPA. It parses every response with the same schemas, so a drifting API fails loudly in the client instead of rendering wrong data.

The browser only talks to the Vercel domain. Vercel serves the static app and rewrites `/api/*` to the API on Render, so the session cookie is first-party and there is no CORS (ADR-007). Preview deployments answer `/api` from MSW instead and never reach the API (ADR-009, [DEPLOY.md](DEPLOY.md)).

## The API

### A request, start to finish

```
request ─► requestLogger ─► helmet ─► setClientIp ─► express.json ─► router
            (request id,                (from X-Forwarded-For,       │
             pino log line)              TRUST_PROXY_HOPS)            ▼
                                                    authenticate ─► validate ─► service ─► repository ─► Prisma
                                                    (req.actor)     (Zod)       (rules,     (queries,
                                                                                 assertCan)  organizationId)
errors thrown anywhere ─────────────────────────────────────────────────────────────► errorHandler ─► problem+json
```

`apps/api/src/app.ts` wires this up. Each feature is a folder in `src/modules/<feature>/` with up to three layers (ADR-003, ADR-011):

| Layer           | Does                                                                                   | Does not                |
| --------------- | -------------------------------------------------------------------------------------- | ----------------------- |
| `routes.ts`     | Parses params, query and body with the shared schemas, calls the service, sets status. | Business rules, queries |
| `service.ts`    | Permission checks (`assertCan`), row scope, rules such as the status machine, errors.  | HTTP, SQL               |
| `repository.ts` | Prisma queries, always with `organizationId` in the `where`.                           | Decide who may do what  |

Shared middleware lives in `src/middleware/`, helpers (env, errors, logger, validation) in `src/lib/`.

### Who is asking: sessions and `req.actor`

Better Auth owns sign-in, sessions, organizations, members and invitations, and its tables keep the names it expects (ADR-006). Our code never reads a session directly. `authenticate` (`src/middleware/authenticate.ts`) turns the session cookie into `req.actor`:

```ts
type Actor = { userId; organizationId; role; customerId }; // customerId only for customer users
```

- Every sign-in lands in the user's organization: an account belongs to exactly one (ADR-012).
- No session, or a session without a membership, is 401 `UNAUTHENTICATED`.
- Routes that set a session cookie themselves (sign-up, invitation sign-up and accept, demo) also check the `Origin` header (`requireTrustedOrigin`) and have a rate limit.

### Multi-tenancy and scope

Every organization's data lives in the same tables, separated by an `organization_id` column. Three rules keep them apart (ADR-008):

1. **`organizationId` comes from `req.actor`, never from the request.** Repositories take it as their first argument.
2. **Out of scope is 404, not 403.** A work order in another organization, or a technician asking for an order not assigned to them, gets the same answer as an id that does not exist. 403 means "this exists for you, but your role may not do this".
3. **Every endpoint has a cross-organization integration test.**

On top of the organization, services narrow by role:

- A **technician** sees only work orders assigned to them. They can look up any customer or machine, but a machine's service history shows only their own orders.
- A **customer user** sees only their own customer's data (`CustomerAccess`). They read their machines and orders through `/portal`, whose response shapes leave out internal fields. The internal machine and work order endpoints are 403 for them.

### Permission matrix

The roles are defined with Better Auth's access control in `src/modules/auth/permissions.ts`. The row scope above is applied in the services on top of this.

| Action                                  | Owner | Admin | Dispatcher | Technician              | Customer                       |
| --------------------------------------- | :---: | :---: | :--------: | ----------------------- | ------------------------------ |
| Read customers and machines             |   ✓   |   ✓   |     ✓      | ✓ (history: own orders) | Own customer only              |
| Create, edit, archive them              |   ✓   |   ✓   |     ✓      |                         |                                |
| Read work orders                        |   ✓   |   ✓   |     ✓      | Assigned to them        | Own, via `/portal`             |
| Create work orders                      |   ✓   |   ✓   |     ✓      |                         | Service request, via `/portal` |
| Assign, invoice, cancel                 |   ✓   |   ✓   |     ✓      |                         |                                |
| Start, wait for parts, resume, complete |   ✓   |   ✓   |     ✓      | Assigned to them        |                                |
| Tick checklist items, log time          |   ✓   |   ✓   |     ✓      | Assigned to them        |                                |
| Edit the checklist                      |   ✓   |   ✓   |     ✓      |                         |                                |
| List members                            |   ✓   |   ✓   |     ✓      |                         |                                |
| Invite, change roles, remove members    |   ✓   |   ✓   |            |                         |                                |
| Invite owners, change or remove owners  |   ✓   |       |            |                         |                                |

The organization always keeps at least one owner: the last one cannot be demoted or removed (409 `LAST_OWNER`).

### Work orders: status machine and versions

The status machine is one pure function in `packages/shared/src/work-order-status.ts`. The API uses it to reject a change, the web app uses it to show only the buttons that will work, so the two cannot disagree.

```
NEW ─assign─► ASSIGNED ─start─► IN_PROGRESS ⇄ WAITING_FOR_PARTS ─complete─► COMPLETED ─invoice─► INVOICED
 └──────────────┴──cancel──► CANCELLED
```

Rules that need data live in the service, next to that data. For example, every checklist item must be done before `complete`.

Work orders are edited by several people at once, so they carry a `version` (ADR-010). A write sends the version it read and updates `WHERE id = ? AND version = ?`. Zero rows updated means someone else saved first: 409 `VERSION_CONFLICT`, and the web app shows a dialog to reload. Every change also writes a `work_order_events` row, which is the order's timeline.

Work order numbers (`WO-1001`, …) come from a per-organization counter row (`org_counters`), incremented in the same transaction as the insert.

### Errors

Everything that goes wrong becomes `application/problem+json` with a stable `code` (ADR-008, `packages/shared/src/schemas/problem.ts`):

| Status | Code                     | When                                                           |
| ------ | ------------------------ | -------------------------------------------------------------- |
| 400    | `VALIDATION_FAILED`      | Input fails the schema or a rule; `errors` lists fields        |
| 401    | `UNAUTHENTICATED`        | No session, or no organization                                 |
| 403    | `FORBIDDEN`              | The role may not do this, or the origin is not trusted         |
| 404    | `NOT_FOUND`              | Does not exist, or is out of scope                             |
| 409    | `VERSION_CONFLICT`       | A stale `version`                                              |
| 409    | `INVALID_TRANSITION`     | The status machine does not allow the action                   |
| 409    | `LAST_OWNER`             | The change would leave the organization without an owner       |
| 410    | `INVITATION_UNAVAILABLE` | The invitation expired, was used or was revoked                |
| 429    | `RATE_LIMITED`           | Too many sign-ups or demos from one address                    |
| 500    | `INTERNAL`               | Anything unexpected; logged with the request id, never a stack |

Services throw a `DomainError` (`src/lib/errors.ts`) and the error handler turns it into the response. Every response carries `X-Request-Id`, and a 500's body has the same id, so a user's report can be found in the logs.

### Data model

```mermaid
erDiagram
  organizations ||--o{ members : has
  users ||--o{ members : "is"
  organizations ||--o{ customers : has
  customers ||--o{ machines : owns
  customers ||--o{ work_orders : "orders"
  machines |o--o{ work_orders : "on"
  users |o--o{ work_orders : "assigned"
  work_orders ||--o{ work_order_events : timeline
  work_orders ||--o{ checklist_items : has
  work_orders ||--o{ time_entries : has
  users ||--o{ customer_access : "customer user"
  customers ||--o{ customer_access : "seen by"
  organizations ||--o| demo_organizations : "is a demo"
```

- **Better Auth's tables:** `users`, `sessions`, `accounts`, `verifications`, `organizations`, `members`, `invitations` (ADR-006).
- **Ours:** `customers`, `machines`, `work_orders`, `work_order_events`, `checklist_items`, `time_entries`, `org_counters`, `customer_access` (which customer a customer user belongs to), `invitation_customers` (the customer an invitation will link) and `demo_organizations`.
- **Every table of ours has `organization_id`**, also child rows such as checklist items, so a scoped query never needs a join to find the organization.
- **Customers and machines are archived, not deleted.** They keep their history.
- **Schema changes** go through `prisma migrate dev`, and the generated SQL is committed. In production the Deploy workflow runs `prisma migrate deploy` before the new API starts ([DEPLOY.md](DEPLOY.md)).

## The web app

| Folder              | What                                                                            |
| ------------------- | ------------------------------------------------------------------------------- |
| `src/app/`          | Routes, the root guard, the staff and portal layouts, role-based navigation     |
| `src/features/<x>/` | One folder per feature: pages, panels, its API hooks (`api.ts`) and tests       |
| `src/shared/`       | The API client, shared UI (`PageHeader`, focus helpers) and hooks               |
| `src/components/ui` | Generated shadcn/ui components                                                  |
| `src/mocks/`        | MSW handlers and sample data, used by tests, `dev:mock` and preview deployments |

- **Routing.** `src/app/routes.tsx` is the route table. `Root` loads `/me`: a 401 shows the landing page or the sign-in page, otherwise the role decides the layout. Staff get the sidebar layout, customer users get the portal layout. `RequireRole` guards each route with the same roles as the API, so a link a role cannot use is not shown. The API still decides; the guard is only for the UI.
- **Panels are routes.** Create and edit forms open as panels on nested routes (`/customers/new`, `/members/invite`), so they can be linked to and the back button closes them. `focusAfterClose` puts focus back on the element that opened the panel.
- **Server state is TanStack Query.** Every call goes through `apiClient` (`src/shared/api/api-client.ts`). It sends the session cookie, parses the response with the shared schema, and turns a problem+json into an `ApiError`. Query keys start with the resource (`["members", …]`), and a mutation invalidates its prefix. 4xx answers are not retried.
- **Filters live in the URL.** List filters and pages are search params, so a filtered view can be shared and survives a reload.
- **Code splitting.** The signed-in app is its own chunk, so the sign-in and landing pages stay small. CI checks the initial bundle against a budget ([performance.md](performance.md)).

## Testing

| Level       | Tool                              | What it covers                                                                                                     |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Unit        | Vitest                            | Schemas, the status machine, pure helpers                                                                          |
| Integration | Vitest + supertest, real Postgres | Every endpoint against the `fieldops_test` database: rules, permissions, the 404 across organizations, rate limits |
| Component   | Vitest + Testing Library + MSW    | Pages and flows in jsdom, through the real `apiClient` and the same MSW handlers as `dev:mock`                     |
| End-to-end  | Playwright                        | The critical chain against the real API and database, and an axe accessibility check of key pages                  |

Integration tests empty the database before each test and create users through the real sign-up and sign-in (`apps/api/src/test/integration.ts`). CI runs all four levels on every pull request, plus format, lint, typecheck and the bundle budget, and blocks the merge if one fails.

## Deployment

| Part     | Host   | How                                                                          |
| -------- | ------ | ---------------------------------------------------------------------------- |
| Web      | Vercel | Every push to `main`; every pull request gets a preview on sample data       |
| API      | Render | After CI passes on `main`: migrate, then Render's deploy hook                |
| Database | Neon   | Free Postgres; the API uses the pooled connection, migrations the direct one |

All three are free tiers (ADR-007). The API sleeps when idle, so the web app checks `/api/health` and shows a banner while it wakes up. Setup, variables and checks are in [DEPLOY.md](DEPLOY.md).
