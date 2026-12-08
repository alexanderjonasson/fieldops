# CLAUDE.md

Guidance for Claude Code (and other AI assistants) working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [PROJECT_STATUS.md](PROJECT_STATUS.md) for where we are.

## Project

FieldOps: service-order management for small service companies. Dispatchers create and assign work orders, technicians complete them on their phones, and customers follow their machines and orders in a portal. Two developers (Alexander, Niklas) build it as a portfolio project with a professional workflow. Decisions are recorded in [docs/adr/](docs/adr/README.md): read the relevant ADR before changing how something works.

## Layout

npm workspaces monorepo (ADR-002):

- `apps/api` (`@fieldops/api`): Express 5 API (ADR-003). Feature code in `src/modules/<feature>/`, shared middleware in `src/middleware/`, helpers in `src/lib/`. Prisma schema and migrations in `prisma/`, generated client in `src/generated/` (git-ignored, never edit).
- `apps/web` (`@fieldops/web`): Vite + React SPA (ADR-001) with React Router, TanStack Query, Tailwind CSS 4 and shadcn/ui. Routes, layouts and role-based navigation in `src/app/`, feature code in `src/features/<feature>/`, shared UI in `src/shared/ui/`, generated shadcn components in `src/components/ui/`. API access goes through `src/shared/api/api-client.ts`. MSW handlers live in `src/mocks/` (ADR-009). Import with the `@/` alias (`@/shared/ui/page`).
- Add shadcn components from `apps/web` with `npx shadcn add <name>`. The CLI writes `import { cn } from "cn"` and adds a `cn` dependency: change the import to `@/lib/utils`, remove the dependency (`npm uninstall cn -w @fieldops/web`) and run `npm run format`.
- `packages/shared` (`@fieldops/shared`): Zod schemas and types for the API contract (ADR-004), imported as TypeScript source by both apps.

## Commands

Run everything from the repo root.

```sh
npm install                 # also generates the Prisma client
npm run db:up               # Postgres in Docker (compose.yaml)
npm run db:migrate          # prisma migrate dev
npm run db:seed             # local only: one organization, 1 000 work orders (FO-056)
npm run dev:api             # API on :3000
npm run dev:web             # web on :5173, proxies /api to :3000
npm run dev:web:mock        # web with MSW, no API needed

npm run format              # Prettier, run before committing
npm run lint                # ESLint with type information
npm run typecheck
npm test                    # unit tests, no database
npm run test:integration    # API against the fieldops_test database (needs db:up)
```

Before you say a change is done, run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:integration`. CI runs the same steps (with a Postgres service) and blocks merging if one fails.

API tests that need the database are named `*.int.test.ts` and use the helpers in `apps/api/src/test/integration.ts`: `resetDatabase()` in `beforeEach`, `signUpOwner()` for a new organization, `signInAs(role, organizationId)` for other roles. Each returns a supertest agent that keeps the session cookie.

## Rules

- **Install dependencies from the root only:** `npm install <pkg> -w @fieldops/api`. Never run `npm install` inside a workspace folder.
- **Contract first.** Request and response shapes are Zod schemas in `packages/shared`. Infer types with `z.infer`, never hand-write them. A contract change is its own PR labeled `contract` and is merged before the features that use it.
- **Every query is scoped by `organizationId`** from `req.actor`, never from the request body. A resource in another organization (or outside a customer's own data) is **404**, not 403 (ADR-008). Add a cross-organization test for every new endpoint.
- **Errors are `application/problem+json`** with a stable `code` (ADR-008). Never return stack traces.
- **Work orders and other shared editable rows use a `version` column**: send the version, update with `WHERE version = ?`, return 409 `VERSION_CONFLICT` on mismatch (ADR-010).
- **Schema changes go through `prisma migrate dev`** and the generated `migration.sql` is committed. Never edit an applied migration.
- **Better Auth owns** `users`, `sessions`, `accounts`, `verifications`, `organizations`, `members` and `invitations`. Keep their column names as Better Auth expects (ADR-006).
- **Mark deliberate shortcuts** with a `// shortcut: <what and why>, replaced in FO-xxx` comment, so they can be found with grep.
- **Never commit secrets.** `.env` is git-ignored. Every new variable goes into `.env.example` with a comment.
- TypeScript is strict with `noUncheckedIndexedAccess` and `verbatimModuleSyntax`: use `import type` for types. TypeScript is pinned to 6.0 until typescript-eslint supports 7.

## Git and pull requests

- Branch from `main`: `<type>/FO-xxx-short-slug`, for example `feat/FO-015-customers-api`.
- PR titles follow Conventional Commits and end with the task ID: `feat(api): add customers endpoints (FO-015)`. CI checks the format, and the title becomes the squash commit message.
- Fill in the PR template, including the **AI assistance** section. Only the human author ticks "I understand and can explain every line".
- Never push to `main`, never force-push a branch someone else is reviewing, and never merge a PR yourself.
