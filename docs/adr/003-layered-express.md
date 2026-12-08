# ADR-003: Layered Express 5 API

- **Status:** Accepted. Folder name superseded by [ADR-011](011-api-modules-folder.md)
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

The API enforces the business rules: the work order status machine, role permissions and organization scoping. Two people will add features in parallel, so every feature should look the same and rules must be testable without HTTP.

## Decision

Use Express 5 with three layers per feature:

1. **Routes:** parse and validate input with the shared Zod schema, call the service, map the result to a response.
2. **Services:** business rules, permissions and transactions. No `req` or `res` here.
3. **Repositories:** all Prisma queries, always filtered by `organizationId`.

Code is grouped by feature (`src/features/work-orders/…`), not by layer.

## Alternatives considered

- **NestJS:** gives this structure out of the box, but decorators and dependency injection are a lot to learn at once and hide what happens.
- **Fastify / Hono:** fast and well typed, but Express has the most learning material and appears most often in job ads.
- **Route handlers with Prisma calls inline:** least code, but business rules become hard to test and easy to duplicate.

## Consequences

- Services can be unit tested with a fake repository.
- Express 5 forwards rejected promises to the error handler, so we need no async wrapper.
- More files per feature than an inline approach. We accept that for consistency.
