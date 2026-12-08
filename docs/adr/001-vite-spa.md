# ADR-001: Vite SPA instead of Next.js

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

FieldOps is a logged-in B2B tool: dispatchers, technicians and customers work behind authentication. No page needs to be indexed by search engines except a small landing page. We are two junior developers who want a frontend and a separate API that we both understand fully, and we host on free tiers.

## Decision

Build the web app as a client-side React SPA with Vite, React Router and TanStack Query. All data comes from our own REST API (`apps/api`).

## Alternatives considered

- **Next.js (App Router):** strong for SEO and server rendering, but adds server components, caching rules and a second backend layer next to Express. That complexity buys us nothing for an app that lives behind a login.
- **Remix / React Router framework mode:** good data loading model, but the same "frontend server" question as Next.js.

## Consequences

- The frontend is static files, so it deploys anywhere (see ADR-007).
- A clear frontend/backend split, which mirrors how many teams work and keeps the API reusable.
- No server rendering: the landing page has weaker SEO. Acceptable for a portfolio project.
- In our Platsbanken sample (2026-12-07), React appeared in far more junior-relevant ads than Next.js, so React fundamentals are the better investment.
