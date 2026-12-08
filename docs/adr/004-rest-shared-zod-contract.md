# ADR-004: REST with shared Zod schemas as the contract

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

The web app and the API are built in parallel, often by different people. The frontend needs to know the exact shape of each request and response before the endpoint exists, and the API must validate everything it receives. Duplicated type definitions on each side drift apart quietly.

## Decision

- The API is JSON over REST under `/api`, with resource-style URLs (`/api/work-orders/:id`) and standard status codes. Errors follow ADR-008.
- Every request body, query string and response body is described by a **Zod schema in `packages/shared`**. TypeScript types are inferred from the schemas (`z.infer`), never written by hand.
- The API validates input with these schemas in a `validate` middleware (FO-013). The web app uses the same types in its API client, and the same schemas in forms where it helps.
- Contract changes come first, in their own pull request with the `contract` label (FO-010, FO-030, FO-040). That PR is merged before the features that depend on it start, so web and API can then be built in parallel against it, with MSW mocking the API in the meantime (ADR-009).

## Alternatives considered

- **OpenAPI spec with generated types and clients:** language-neutral and good tooling, but a YAML spec plus a generator is more machinery than two TypeScript apps need.
- **tRPC:** end-to-end types with no schema files, but it hides HTTP. We want a plain REST API that we can explain, test with curl and use from other clients later.
- **GraphQL:** flexible queries are not a need here, and it adds a schema language, resolvers and client caching rules.

## Consequences

- A breaking contract change fails typecheck in both apps in the same CI run (see ADR-002).
- The API has a single source of validation, and validation errors map to one problem+json format.
- Contract pull requests are a scheduling dependency: if one is late, the features behind it wait.
- There is no published API description for third parties. If we need one later, it can be generated from the Zod schemas.
