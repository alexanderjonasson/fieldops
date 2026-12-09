# Project status

Where FieldOps stands right now. Update this file at the end of each sprint, and when a milestone closes. The issue tracker is the source of truth for single tasks. This page is the summary.

**Last updated:** 2026-12-09 · **Current sprint:** 5 · **Next release:** v1.0.0 (M4)

**Live:** [fieldops-drab-three.vercel.app](https://fieldops-drab-three.vercel.app)

## Milestones

| Milestone        | Goal                                                           | Status                                             |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------------- |
| M0 Team ready    | Repo, tooling, CI, database, ADRs, wireframes, auth spike      | ✅ Done (11 of 11)                                 |
| M1 Live          | Sign-up, customers, work order list, deployed demo             | ✅ Done (12 of 12)                                 |
| M2 Full workflow | Machines, assignment, status machine, members, first E2E       | 13 of 18 done; the customer portal is what remains |
| M3 MVP complete  | Checklists, time entries, technician view, customer portal     | 5 of 9 done                                        |
| M4 v1.0.0        | Demo mode, security, accessibility, performance, docs, release | 2 of 7 done; README and bug fixes in review        |

## Done

- **Foundation:** npm workspaces monorepo with strict TypeScript, ESLint and Prettier; Postgres in Docker with Prisma 7; ADR 001–011; wireframes; CLAUDE.md and the contributing guide.
- **CI:** format, lint, typecheck, unit, integration and Playwright tests, a bundle size budget and a PR title check on every pull request. Deploys run on merge to `main`.
- **Production:** web on Vercel with an `/api` rewrite to the API on Render, database on Neon. `/health` plus a banner while the free API host wakes up (FO-019, FO-052).
- **Auth and members:** sign-up with an organization, sign-in, roles and access control, `req.actor` and `/me`. Invitations by link, the members page and the accept page (FO-011, FO-012, FO-036).
- **Customers and machines:** API and UI with search, create, edit and archive, and machine pages with service history (FO-015, FO-016, FO-034, FO-035, FO-038).
- **Work orders:** create and list with URL filters, the detail page with timeline, assignment, the status machine, checklist with a completion rule, time entries, the version conflict dialog, and the technician's "My orders" on a phone (FO-017, FO-018, FO-031–FO-033, FO-041–FO-044).
- **Landing page** and the demo role switcher, ready for the demo API (FO-051).
- **Quality:**
  - security review with fixes ([docs/security.md](docs/security.md));
  - security headers and rate limits (FO-055), verified in production;
  - accessibility pass with axe in CI;
  - Lighthouse 100, code splitting and an API timing script;
  - seed data with 1 000 orders (FO-054, FO-056, FO-058, FO-060, FO-061).
- **Project board** with the views Board, Sprint table, By assignee and Roadmap (FO-001).
- **Bug bash** (FO-064): FO-067, FO-068 and FO-070 are fixed. A second round on invitations found FO-071 and FO-072.

## In review

| PR   | What                                                                       |
| ---- | -------------------------------------------------------------------------- |
| #123 | Contract for the customer portal and service requests (FO-040)             |
| #124 | Machine serial numbers that differ only in case count as the same (FO-069) |
| #125 | A machine's install date cannot be in the future (FO-069)                  |
| #126 | README with live link, screenshots, architecture and owners (FO-062)       |
| #127 | E2E chain: dispatch → technician → completed (FO-053, first part)          |
| #131 | "Sign out and continue" on the accept page shows the sign-up form (FO-072) |

## Next up

- **Customer portal** (Niklas): scoped portal API, portal UI and service requests (FO-045, FO-046, FO-047). Then the customer step of the E2E chain (FO-053).
- **Demo mode** (Niklas): `POST /demo` with an isolated organization and three users (FO-050). The landing page already calls it.
- **Members:** change a member's role or remove a member, with a guard for the last owner (FO-057).
- **Vercel preview deployments** in MSW mode (FO-048).
- **Docs and release:** case study, ARCHITECTURE.md and API docs (FO-063), then the v1.0.0 release (FO-066).
- **Several organizations per user** (FO-071): decide whether a user may belong to more than one organization, then either refuse the second one or add an organization switcher.

## Known shortcuts

Marked in code with `// shortcut:`. Run `grep -rn "shortcut:" apps packages e2e` for the current list. The main ones:

- Sign-up, and sign-up from an invitation, create the user and the organization or membership in two steps, not one transaction.
- Pickers load the first 100 customers, machines or technicians into a plain select. A searchable picker comes when the lists grow.
- Member roles are read-only and members cannot be removed yet (FO-057).
- `/me` reports no organization as a demo until FO-050 adds the flag.

## Open questions

- **TypeScript 7:** pinned to 6.0 until typescript-eslint supports 7 (see ADR-002).
