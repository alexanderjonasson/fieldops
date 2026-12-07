# Project status

Where FieldOps stands right now. Update this file at the end of each sprint, and when a milestone closes. The issue tracker is the source of truth for single tasks. This page is the summary.

**Last updated:** 2026-12-07 · **Current sprint:** 0 → 1 · **Next release:** v1.0.0 (M4)

## Milestones

| Milestone        | Goal                                                           | Status                                 |
| ---------------- | -------------------------------------------------------------- | -------------------------------------- |
| M0 Team ready    | Repo, tooling, CI, database, ADRs, wireframes, auth spike      | Almost done (FO-001/006b/007/008 open) |
| M1 Live          | Sign-up, customers, work order list, deployed demo             | In progress (3 of 12 done)             |
| M2 Full workflow | Machines, assignment, status machine, members, first E2E       | Not started                            |
| M3 MVP complete  | Checklists, time entries, technician view, customer portal     | Not started                            |
| M4 v1.0.0        | Demo mode, security, accessibility, performance, docs, release | Not started                            |

## Done

- **Monorepo:** npm workspaces `apps/api`, `apps/web` and `packages/shared`, with strict TypeScript, ESLint (typed) and Prettier (FO-002).
- **CI:** format, lint, typecheck and tests, plus a PR title check, on every PR (FO-004).
- **Database:** Postgres in Docker Compose, Prisma 7, auth/org base schema (FO-003).
- **ADRs:** ADR 001–010 written (FO-005a, FO-005b).
- **Wireframes:** order list, order detail, technician "My orders" (FO-006a).
- **Auth:** Better Auth wired in with a session cookie (FO-007 API side). Roles, sign-up with organization, `req.actor` and `GET /api/v1/me` (FO-011).
- **Contract:** schemas for me, customers, work orders and problem details (FO-010).
- **Web data layer:** `apiClient`, `ApiError`, QueryClient and MSW mock mode (FO-014).

## In progress / next up

- **M0 leftovers:**
  - wireframes for landing, customers, machine, portal and members (FO-006b);
  - verify browser sign-in through the Vite proxy and close the spike (FO-007);
  - this file, CONTRIBUTING.md and CLAUDE.md (FO-008);
  - finish the repo setup and the project board (FO-001).
- **M1:**
  - error middleware and logging (FO-013);
  - sign-up/sign-in UI (FO-012);
  - customers API and UI (FO-015, FO-016);
  - work orders API and list (FO-017, FO-018);
  - app shell (FO-020);
  - integration test harness (FO-021);
  - first deploy (FO-019).

## Known shortcuts

Marked in code with `// shortcut:`. Run `grep -rn "shortcut:" apps packages` for the current list.

- `sendProblem` helper instead of `DomainError` and error middleware: replaced in FO-013.
- Sign-up creates the user and the organization in two steps, not one transaction.
- `req.actor.customerId` is always `null` until `CustomerAccess` exists (FO-036).

## Open questions

- **API folder layout:** ADR-003 says `src/features/<feature>/`, but the code uses `src/modules/<feature>/`. Pick one, and either move the code or supersede ADR-003.
- **TypeScript 7:** pinned to 6.0 until typescript-eslint supports 7 (see ADR-002).
