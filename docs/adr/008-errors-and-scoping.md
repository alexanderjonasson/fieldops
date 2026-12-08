# ADR-008: problem+json errors and 404 for out-of-scope resources

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

The frontend needs one predictable error format so forms and toasts can handle every failure the same way. FieldOps is multi-tenant: a user must never learn that a resource in another organization exists.

## Decision

- Every error response uses `application/problem+json` (RFC 9457) with `type`, `title`, `status`, `detail` and a stable `code` (for example `VALIDATION_FAILED`, `VERSION_CONFLICT`). Validation errors add a field list.
- One error-handling middleware turns thrown domain errors into problem responses. Stack traces are logged, never returned.
- A resource outside the user's organization, or outside a customer's own data, returns **404**, not 403. Repositories filter by `organizationId`, so such a row is simply "not found".
- 403 is used only when the user can see a resource but their role may not perform the action.

## Alternatives considered

- **Ad hoc `{ error: "..." }` objects:** simpler at first, but every endpoint drifts.
- **403 for other organizations' data:** leaks that the ID exists.

## Consequences

- The frontend has one error type in `packages/shared` and one place to map codes to messages.
- Tests must cover cross-organization access returning 404.
