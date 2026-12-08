# ADR-002: Monorepo with npm workspaces

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

FieldOps has a React web app and an Express API that must agree on request and response shapes (see ADR-004). Two people change both sides, often in the same pull request. We want one place for issues, CI and reviews, and we want a type change in the contract to break the build on both sides at once.

## Decision

One repository with npm workspaces:

- `apps/web` (`@fieldops/web`): Vite SPA (ADR-001).
- `apps/api` (`@fieldops/api`): Express API (ADR-003).
- `packages/shared` (`@fieldops/shared`): Zod schemas, types and pure domain logic used by both apps. It is consumed as TypeScript source, with no build step of its own.

All tooling runs from the root: `npm run lint`, `typecheck`, `test` and `build` cover every workspace. One `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`), one ESLint flat config and one Prettier config apply everywhere. Dependencies are installed from the root only (`npm install <pkg> -w @fieldops/api`).

## Alternatives considered

- **Separate repositories for web and API:** a contract change needs two coordinated pull requests and a published package, which is a lot of process for two people.
- **pnpm workspaces:** stricter dependency isolation and faster installs, but one more tool to learn and set up in CI and on Vercel/Render. npm ships with Node.
- **Turborepo or Nx on top:** caching and task graphs pay off with many packages. With three workspaces, plain npm scripts are enough, and we can add one later without moving code.

## Consequences

- A change in `packages/shared` is type-checked against both apps in the same CI run.
- `packages/shared` must stay free of Node-only and browser-only code, since both apps import it.
- Because `shared` is TypeScript source, the API needs a build or bundling step for production (FO-019).
- TypeScript is pinned to 6.0 for now because typescript-eslint does not yet support TypeScript 7 (FO-002 part B). We move to 7 when it does.
