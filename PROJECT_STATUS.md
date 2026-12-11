# Project status

Where FieldOps stands right now. Update this file at the end of each sprint, and when a milestone closes. The issue tracker is the source of truth for single tasks. This page is the summary.

**Last updated:** 2026-12-11 · **Current sprint:** 6 · **Next release:** v1.0.0 (M4), ready to tag

**Live:** [fieldops-drab-three.vercel.app](https://fieldops-drab-three.vercel.app)

## Milestones

| Milestone        | Goal                                                           | Status                                    |
| ---------------- | -------------------------------------------------------------- | ----------------------------------------- |
| M0 Team ready    | Repo, tooling, CI, database, ADRs, wireframes, auth spike      | ✅ Done (11 of 11)                        |
| M1 Live          | Sign-up, customers, work order list, deployed demo             | ✅ Done (12 of 12)                        |
| M2 Full workflow | Machines, assignment, status machine, members, first E2E       | ✅ Done (18 of 18)                        |
| M3 MVP complete  | Checklists, time entries, technician view, customer portal     | ✅ Done (9 of 9)                          |
| M4 v1.0.0        | Demo mode, security, accessibility, performance, docs, release | 6 of 7 done; the release (FO-066) remains |

## Done

- **Foundation:** npm workspaces monorepo with strict TypeScript, ESLint and Prettier; Postgres in Docker with Prisma 7; ADR 001–012; wireframes; CLAUDE.md and the contributing guide.
- **CI:** format, lint, typecheck, unit, integration and Playwright tests, a bundle size budget and a PR title check on every pull request. Deploys run on merge to `main`.
- **Production:** web on Vercel with an `/api` rewrite to the API on Render, database on Neon. `/health` plus a banner while the free API host wakes up (FO-019, FO-052). Every pull request gets a Vercel preview with sample data and no backend (FO-048).
- **Auth and members:** sign-up with an organization, sign-in, roles and access control, `req.actor` and `/me`. Invitations by link, the members page and the accept page, and changing roles or removing members with a guard for the last owner (FO-011, FO-012, FO-036, FO-057). An account belongs to one organization (ADR-012).
- **Customers and machines:** API and UI with search, create, edit and archive, machine pages with service history, and hour meters with a "Service due" flag within 50 hours of the next service (FO-015, FO-016, FO-034, FO-035, FO-038).
- **Work orders:** create and list with URL filters, the detail page with timeline, assignment, the status machine, checklist with a completion rule, time entries, photos, the customer's address, the version conflict dialog, and the technician's "My orders" on a phone (FO-017, FO-018, FO-031–FO-033, FO-041–FO-044, FO-075).
- **Customer portal:** the customer's own machines and orders, and service requests with photos that land as new orders (FO-040, FO-045–FO-047).
- **Demo mode:** a landing page that introduces the product with real screenshots, and `POST /demo`: each visitor gets their own organization with sample data and three users to switch between, deleted after 24 hours (FO-050, FO-051).
- **Design:** a redesign for heavy machinery service, with dark mode, a new landing page and screenshots in the README.
- **Quality:**
  - security review with fixes ([docs/security.md](docs/security.md));
  - security headers and rate limits (FO-055), verified in production;
  - accessibility pass with axe in CI;
  - Lighthouse on production, code splitting and an API timing script ([docs/performance.md](docs/performance.md));
  - seed data with 1 000 orders (FO-054, FO-056, FO-058, FO-060, FO-061);
  - E2E chain dispatch → technician → completed → customer portal (FO-053).
- **Docs:** README with screenshots and the limits before real use, [case study](docs/CASE_STUDY.md), [architecture](docs/ARCHITECTURE.md) and [API reference](docs/API.md) (FO-062, FO-063).
- **Project board** with the views Board, Sprint table, By assignee and Roadmap (FO-001).
- **Bug bash** (FO-064, FO-065): all eleven issues found are fixed (FO-067–FO-077).

## In review

Nothing open.

## Next up

- **Release:** v1.0.0 with a tag, a GitHub Release and generated notes (FO-066).
- After v1.0.0, see "Limits" in the README for what real use would need: a paid API host, object storage for photos, backups, email, password reset and legal pages.

## Known shortcuts

Marked in code with `// shortcut:`. Run `grep -rn "shortcut:" apps packages e2e` for the current list. The main ones:

- Sign-up, and sign-up from an invitation, create the user and the organization or membership in two steps, not one transaction.
- Pickers load the first 100 customers, machines or technicians into a plain select. A searchable picker comes when the lists grow.
- The machine serial number check and the checklist completion rule are checked before the write, not inside one transaction.

## Open questions

- **TypeScript 7:** pinned to 6.0 until typescript-eslint supports 7 (see ADR-002).
