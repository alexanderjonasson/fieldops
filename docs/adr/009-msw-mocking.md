# ADR-009: MSW for parallel work and preview environments

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

Frontend and backend work on a feature often start at the same time, right after the contract is merged (ADR-004). The frontend should not wait for the endpoint. We also want a preview link on every pull request for review, but a full backend per preview (API and database) costs money and setup time. Component and page tests need realistic API responses without a running server.

## Decision

Use **Mock Service Worker (MSW)** in `apps/web` to mock the API at the network level:

- Handlers live next to the web app and return data typed with the shared schemas from `packages/shared`, so mocks break at compile time when the contract changes.
- **Dev:** `VITE_API_MOCKING=true` starts the MSW service worker, so the app runs without the API (FO-014).
- **Tests:** Vitest uses the same handlers through MSW's Node integration, so page and hook tests exercise the real `apiClient`.
- **Previews:** Vercel preview deployments build with mocking on, so every pull request gets a link that works without a backend (FO-048). Production never enables it.

## Alternatives considered

- **Hard-coded fake data inside components or hooks:** quick, but it bypasses the API client and has to be removed later.
- **json-server or a separate mock server:** another process to run and deploy, and its data is not typed against our contract.
- **A real backend per preview (Render preview environments and Neon branches):** the most realistic, but costs money or hits free-tier limits, and is slower to set up.

## Consequences

- The frontend can be built and reviewed before the API exists.
- Mocks can drift from real behavior (for example permission rules or validation messages). The end-to-end tests against the real API (FO-037, FO-053) are the safety net.
- Handlers are code to maintain: every new endpoint needs one.
- Mocking must never be enabled in production builds. The flag is checked at build time.
