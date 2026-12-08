# ADR-005: PostgreSQL with Prisma

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

The data is relational: organizations own customers, customers own machines, work orders link machines, technicians, checklists and time entries. We need transactions (status changes write an event in the same transaction), unique constraints and the version check from ADR-010. The free host (Neon, ADR-007) runs PostgreSQL. Both of us need to read and change the schema with confidence, and migrations must run the same way locally, in CI and in production.

## Decision

- **PostgreSQL** everywhere: Docker Compose locally (`compose.yaml`, Postgres 17), Neon in production. A separate `fieldops_test` database is created for integration tests.
- **Prisma 7** as ORM and migration tool, living in `apps/api`:
  - `prisma/schema.prisma` is the single source of truth for tables. Changes go through `prisma migrate dev`, and the generated SQL migrations are committed.
  - `prisma.config.ts` reads `DATABASE_URL` from the root `.env`.
  - The client is generated into `src/generated/` (git-ignored, generated on `npm install`) and uses the `@prisma/adapter-pg` driver adapter.
- Prisma is only used in repositories (ADR-003), and every query is scoped by `organizationId` (ADR-008).
- Tables are snake_case plurals via `@@map`. Tables owned by Better Auth keep its camelCase column names so its adapter needs no mapping (ADR-006).

## Alternatives considered

- **Drizzle:** closer to SQL and lighter, but the schema lives in TypeScript and migrations are less guided. Prisma's schema file and migration workflow are easier to learn and review.
- **Kysely or raw SQL with `pg`:** full control, but we would write and type every query and every migration by hand.
- **MongoDB:** the data is relational and needs transactions across documents, which a document store makes harder.
- **SQLite locally, Postgres in production:** quick to start, but the two behave differently (types, constraints), and bugs would show up only in production.

## Consequences

- Schema review happens on the generated `migration.sql` in pull requests, which makes destructive changes visible.
- `prisma migrate deploy` runs in CI before each deploy (FO-019). A migration that fails blocks the release.
- Prisma's query API hides some SQL. Complex reports may need `$queryRaw` or TypedSQL.
- Prisma 7 requires a driver adapter and `prisma.config.ts`. Older guides that put the URL in `schema.prisma` no longer apply.
