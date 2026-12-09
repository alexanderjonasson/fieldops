# Architecture Decision Records

Short records of decisions that shape the codebase. Copy `000-template.md` for a new ADR, use the next free number and keep it to one page. Never rewrite an accepted ADR: write a new one that supersedes it.

| ADR                                        | Decision                                                | Status   |
| ------------------------------------------ | ------------------------------------------------------- | -------- |
| [001](001-vite-spa.md)                     | Vite SPA instead of Next.js                             | Accepted |
| [002](002-monorepo-npm-workspaces.md)      | Monorepo with npm workspaces                            | Accepted |
| [003](003-layered-express.md)              | Layered Express 5 API (folder name: see ADR-011)        | Accepted |
| [004](004-rest-shared-zod-contract.md)     | REST with shared Zod schemas as the contract            | Accepted |
| [005](005-postgresql-prisma.md)            | PostgreSQL with Prisma                                  | Accepted |
| [006](006-better-auth-organization.md)     | Better Auth with the organization plugin                | Accepted |
| [007](007-hosting.md)                      | Hosting on Vercel, Render and Neon with a rewrite proxy | Accepted |
| [008](008-errors-and-scoping.md)           | problem+json errors and 404 for out-of-scope resources  | Accepted |
| [009](009-msw-mocking.md)                  | MSW for parallel work and preview environments          | Accepted |
| [010](010-optimistic-concurrency.md)       | Optimistic concurrency with a `version` column          | Accepted |
| [011](011-api-modules-folder.md)           | API feature code in `src/modules/`                      | Accepted |
| [012](012-one-organization-per-account.md) | An account belongs to one organization                  | Proposed |
