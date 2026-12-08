# ADR-011: API feature code lives in `src/modules/`

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

ADR-003 groups API code by feature in `src/features/<feature>/`. The first API feature (FO-011) was written in `src/modules/auth/`, and CLAUDE.md documents `src/modules/`. The ADR and the code disagree, and FO-015 is about to add the next feature folder. The web app uses `src/features/<feature>/` (Bulletproof React style).

## Decision

API feature code lives in `apps/api/src/modules/<feature>/`, for example `src/modules/customers/`. Everything else in ADR-003 stays: routes, services and repositories per feature, grouped by feature and not by layer.

This supersedes only the folder name in ADR-003.

## Alternatives considered

- **`src/features/` as ADR-003 says:** the same word in both apps, but it means moving `modules/auth` and every import that points to it, for no change in behaviour.

## Consequences

- No code moves. FO-015 and later API features go in `src/modules/`.
- "Module" matches the most common Node backend convention (NestJS), and the different folder name makes it obvious at a glance whether a path is in the API (`modules/`) or the web app (`features/`).
