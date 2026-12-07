# Architecture Decision Records

Short records of decisions that shape the codebase. Copy `000-template.md` for a new ADR, use the next free number and keep it to one page. Never rewrite an accepted ADR: write a new one that supersedes it.

| ADR                                  | Decision                                                | Status            |
| ------------------------------------ | ------------------------------------------------------- | ----------------- |
| [001](001-vite-spa.md)               | Vite SPA instead of Next.js                             | Accepted          |
| 002                                  | Monorepo with npm workspaces                            | Planned (FO-005b) |
| [003](003-layered-express.md)        | Layered Express 5 API                                   | Accepted          |
| 004                                  | REST with shared Zod schemas as the contract            | Planned (FO-005b) |
| 005                                  | PostgreSQL with Prisma                                  | Planned (FO-005b) |
| 006                                  | Better Auth with the organization plugin                | Planned (FO-005b) |
| [007](007-hosting.md)                | Hosting on Vercel, Render and Neon with a rewrite proxy | Accepted          |
| [008](008-errors-and-scoping.md)     | problem+json errors and 404 for out-of-scope resources  | Accepted          |
| 009                                  | MSW for parallel work and preview environments          | Planned (FO-005b) |
| [010](010-optimistic-concurrency.md) | Optimistic concurrency with a `version` column          | Accepted          |
