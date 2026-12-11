# FieldOps

Service-order management for small service companies. Dispatchers create and assign work orders, technicians complete them on their phones, and customers follow their machines and orders in a portal. The demo data comes from one trade: service of drill rigs, excavators and loaders.

Built by two developers, Alexander and Niklas, as a portfolio project with the workflow of a professional team: issues, small pull requests reviewed by the other developer, CI on every change, and decisions recorded as ADRs.

**Live:** [fieldops-drab-three.vercel.app](https://fieldops-drab-three.vercel.app). The API runs on a free host that sleeps when idle, so the first request can take up to a minute. Open a one-click demo as a dispatcher, technician or customer, or sign up to get your own organization.

React · TypeScript · Express · PostgreSQL · Prisma · Better Auth · TanStack Query · Tailwind · Playwright

![Work order list](docs/screenshots/work-orders.png)

| Work order with checklist and timeline          | Technician on a phone                                            |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| ![Work order](docs/screenshots/work-order.png)  | ![My orders on a phone](docs/screenshots/my-orders-mobile.png)   |
| **Machine with hours and service history**      | **Landing page**                                                 |
| ![Machine page](docs/screenshots/machine.png)   | ![Landing page](docs/screenshots/landing.png)                    |
| **Customer portal**                             | **Dark mode**                                                    |
| ![Customer portal](docs/screenshots/portal.png) | ![Work order in dark mode](docs/screenshots/work-order-dark.png) |

## What it does

- **Dispatchers** create work orders for a customer and machine, assign technicians, and follow every order in a filterable list.
- **Technicians** see their own orders on a phone, work through the checklist, log time, add photos of the fault and the finished job, and move the order to completed.
- **Customers** see their own machines and orders in a portal and request a service visit, with photos of the fault.
- **Owners and admins** do everything a dispatcher does, and also invite members, change their roles and remove them.
- **Dispatchers** also keep the customer and machine registers up to date, including each machine's hour meter. A machine within 50 hours of its next service is flagged "Service due".
- **Everyone** gets light and dark mode, and every page works on a phone.

## Documentation

- [Case study](docs/CASE_STUDY.md): the problem, how we worked, and the problems we hit on the way.
- [Architecture](docs/ARCHITECTURE.md): layers, tenancy, the permission matrix, the data model, the web app and testing.
- [API reference](docs/API.md): every endpoint, its roles, and the schemas it takes and answers.
- [Deploy](docs/DEPLOY.md), [security](docs/security.md), [accessibility](docs/accessibility.md) and [performance](docs/performance.md).

## Architecture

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

- **One origin for the browser.** Vercel serves the SPA and forwards `/api/*` to the API, so the session cookie is first-party and needs no CORS ([ADR-007](docs/adr/007-hosting.md)).
- **Contract first.** Every request and response is a Zod schema in `packages/shared`. The API validates with it, the web app parses responses with it, and both infer their types from it ([ADR-004](docs/adr/004-rest-shared-zod-contract.md)).
- **Multi-tenant by organization.** Every query is scoped by the signed-in user's organization. Anything outside it, or outside a customer's own data, is a 404 rather than a 403. Errors are `application/problem+json` with stable codes ([ADR-008](docs/adr/008-errors-and-scoping.md)).
- **No lost updates.** Work orders carry a `version`, so a stale save is a 409 and the UI asks the user to reload ([ADR-010](docs/adr/010-optimistic-concurrency.md)). The status machine in `packages/shared` decides which actions each role may take, in the API and the UI alike.
- **Auth.** Better Auth with its organization plugin manages sessions, members, roles and invitations ([ADR-006](docs/adr/006-better-auth-organization.md)).

| Folder            | What                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------- |
| `apps/web`        | Vite + React SPA: React Router, TanStack Query, Tailwind CSS 4, shadcn/ui, MSW mocks  |
| `apps/api`        | Express 5 API, one folder per feature in `src/modules/`, Prisma schema and migrations |
| `packages/shared` | Zod schemas, inferred types and the work order status machine                         |
| `e2e`             | Playwright tests, including an axe accessibility check, run in CI                     |

### Architecture decisions

| ADR                                                 | Decision                                                |
| --------------------------------------------------- | ------------------------------------------------------- |
| [001](docs/adr/001-vite-spa.md)                     | Vite SPA instead of Next.js                             |
| [002](docs/adr/002-monorepo-npm-workspaces.md)      | Monorepo with npm workspaces                            |
| [003](docs/adr/003-layered-express.md)              | Layered Express 5 API                                   |
| [004](docs/adr/004-rest-shared-zod-contract.md)     | REST with shared Zod schemas as the contract            |
| [005](docs/adr/005-postgresql-prisma.md)            | PostgreSQL with Prisma                                  |
| [006](docs/adr/006-better-auth-organization.md)     | Better Auth with the organization plugin                |
| [007](docs/adr/007-hosting.md)                      | Hosting on Vercel, Render and Neon with a rewrite proxy |
| [008](docs/adr/008-errors-and-scoping.md)           | problem+json errors and 404 for out-of-scope resources  |
| [009](docs/adr/009-msw-mocking.md)                  | MSW for parallel work and preview environments          |
| [010](docs/adr/010-optimistic-concurrency.md)       | Optimistic concurrency with a `version` column          |
| [011](docs/adr/011-api-modules-folder.md)           | API feature code in `src/modules/`                      |
| [012](docs/adr/012-one-organization-per-account.md) | An account belongs to one organization                  |

## Quality

- **Tests:** unit tests for the contract, status machine and UI (Vitest, Testing Library, MSW); integration tests for every endpoint against a real Postgres, including a cross-organization test per module; Playwright end-to-end tests with an axe check.
- **CI** runs format, lint, typecheck, unit, integration and end-to-end tests and a bundle size budget on every pull request. A failing check blocks the merge.
- **Security:** reviewed against a checklist, with findings fixed or tracked ([docs/security.md](docs/security.md)). Secret scanning, Dependabot and CodeQL are on.
- **Accessibility:** keyboard pass, focus management in panels and dialogs, and axe on key pages in CI ([docs/accessibility.md](docs/accessibility.md)).
- **Performance:** Lighthouse performance 99–100 on mobile and 100 on desktop for the public pages, the signed-in app split into lazy chunks, and an API timing script ([docs/performance.md](docs/performance.md)).

## Limits

FieldOps runs the same code in the demo as a real company would use: real accounts, data kept apart per organization, and permissions checked in the API. What separates it from a product a company could depend on is the hosting and a few features around it:

- **Free hosting.** The API sleeps after 15 minutes without traffic, so the first request then takes about a minute. The free database is small, and photos are stored in it: fine for a demo, but they belong in object storage (S3 or R2) before real use. Backups are only what Neon's free tier keeps.
- **No email.** An invitation is a link the admin copies and sends. Nothing is emailed when an order is assigned or completed.
- **No password reset.** A user who forgets their password cannot reset it, and there is no admin tool for it either.
- **No legal pages.** A privacy policy and terms of use are needed before real customer data goes in.

These were left out on purpose, to finish the whole flow from dispatch to the customer portal first. [docs/DEPLOY.md](docs/DEPLOY.md) and [docs/security.md](docs/security.md) list the technical limits.

## Who owned what

Every task had one owner and was reviewed by the other developer. The full list is in the issues.

| Area                     | Alexander                                                                                                                                                    | Niklas                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Project and delivery     | Repository, CI, deployment to Vercel, Render and Neon (FO-001, FO-004, FO-019)                                                                               | Docker and Prisma setup, integration test harness, CLAUDE.md and contributing guide (FO-003, FO-021, FO-008) |
| Auth and members         | Roles and access control, `req.actor` (FO-011)                                                                                                               | Sign-in and sign-up UI, invitations and members page (FO-012, FO-036)                                        |
| API foundations          | API client, error type and MSW mock mode on the web side (FO-014)                                                                                            | Error handling, request IDs and logging (FO-013)                                                             |
| Work orders              | API, list, detail page, assignment, status machine, checklist, time entries, technician view, conflict dialog (FO-017, FO-018, FO-031–FO-033, FO-041–FO-044) |                                                                                                              |
| Customers and machines   |                                                                                                                                                              | API and UI, archiving, service history (FO-015, FO-016, FO-034, FO-035, FO-038)                              |
| Customer portal and demo | Landing page and demo role switcher (FO-051)                                                                                                                 | Portal, service requests and demo mode (FO-045–FO-047, FO-050), waking-server banner (FO-052)                |
| UI foundations           | Redesign, dark mode, photos and machine hours before v1.0.0 (#155–#157)                                                                                      | App shell, navigation and design system (FO-020)                                                             |
| Quality                  | End-to-end tests, accessibility, performance (FO-037, FO-054, FO-058, FO-061)                                                                                | Security headers and rate limits, seed data (FO-055, FO-056)                                                 |

Together: the monorepo scaffold (FO-002), the auth spike (FO-007), the API contracts (FO-010, FO-030, FO-040) and the security review (FO-060). ADRs and wireframes were split between us.

AI assistance (Claude Code) was used throughout and is declared in every pull request, where the author also confirms they can explain every line.

## Getting started

Requires Node 24 (see `.nvmrc`) and Docker.

```sh
npm install                # also generates the Prisma client
cp .env.example .env       # defaults match docker compose
npm run db:up              # start Postgres (waits until healthy)
npm run db:migrate         # apply migrations (prisma migrate dev)
npm run db:seed            # optional: a demo organization with 1 000 work orders
npm run dev:api            # API on http://localhost:3000
npm run dev:web            # web on http://localhost:5173
```

`npm run dev:web:mock` runs the web app on MSW mocks, without the API. The seeded users and their password are listed in [docs/performance.md](docs/performance.md).

```sh
npm run lint && npm run typecheck
npm test                   # unit tests
npm run test:integration   # API against the fieldops_test database
npm run test:e2e           # Playwright; set E2E_DATABASE_URL first (see .env.example)
```

Other database scripts: `npm run db:down` stops the container (data is kept in the `pgdata` volume), and `npm run db:studio -w @fieldops/api` opens Prisma Studio.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work, [PROJECT_STATUS.md](PROJECT_STATUS.md) for where the project stands and [docs/DEPLOY.md](docs/DEPLOY.md) for the production setup.
