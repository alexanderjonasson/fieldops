# Case study: FieldOps

FieldOps is service-order management for small service companies: the office creates and assigns work orders, technicians complete them on their phones, and customers follow their machines and orders in a portal. Two developers, Alexander and Niklas, built it as a portfolio project. Our goal was not only the product but the way it was built: the workflow of a small professional team.

**Live:** [fieldops-drab-three.vercel.app](https://fieldops-drab-three.vercel.app). Open a one-click demo as a dispatcher, technician or customer. **Code and decisions:** [README](../README.md), [ARCHITECTURE.md](ARCHITECTURE.md), [API.md](API.md) and [the ADRs](adr/README.md).

## The problem

A small service company (a few technicians, a few hundred customers with machines such as dishwashers or ice machines) often runs on phone calls, a spreadsheet and memory. Three groups need the same information in different shapes:

- **The office** needs every open order, who has it, and what is stuck waiting for parts.
- **A technician** needs today's orders on a phone, a checklist, and a way to log time without paperwork.
- **A customer** wants to know when their machine was last serviced and how their request is going, without calling.

## What we built

- **Work orders** with a status machine (new, assigned, in progress, waiting for parts, completed, invoiced, cancelled), a timeline of every change, a checklist that must be done before completing, and time entries.
- **Customers and machines** with search, archiving, and each machine's service history.
- **A technician view** made for a phone: my orders, start, wait for parts, tick the checklist, log time, complete.
- **A customer portal:** the customer's own machines and orders, and a form to request service, which shows up in the office as a new order.
- **Members and roles:** owner, admin, dispatcher, technician and customer, invitations by link, role changes, and a guard so an organization never loses its last owner.
- **A demo mode:** every visitor gets their own organization with sample data and can switch between the three roles.

## How we worked

- **Issues and small pull requests.** Every task was an issue with an ID (FO-001 and on), an owner and acceptance criteria. Each became one branch and one pull request, reviewed by the other developer. Nobody merged their own pull request.
- **Contract first.** Every request and response is a Zod schema in a shared package (ADR-004). A contract change was its own pull request, merged before the API and UI that used it. Then the API and the web app could be built at the same time, the web app against MSW mocks typed with the same schemas (ADR-009).
- **Decisions in writing.** Twelve ADRs record what we chose and what we gave up, from Vite instead of Next.js to "an account belongs to one organization".
- **CI as the gate.** Format, lint, typecheck, unit, integration and end-to-end tests, an accessibility check and a bundle size budget run on every pull request, and a red check blocks the merge.
- **AI assistance in the open.** We used Claude Code throughout. Every pull request says what it generated, and the human author confirms they can explain every line.

By the time this was written, about 75 pull requests had been merged and over 50 issues closed.

## Decisions that shaped it

- **One origin for the browser.** Vercel serves the app and rewrites `/api/*` to the API on Render. The session cookie stays first-party, with no CORS and no third-party cookie problems (ADR-007).
- **Tenancy in every query.** All organizations share the tables, and every query takes the organization from the session, never from the request. A record outside your scope is a 404, not a 403, so ids from another organization reveal nothing (ADR-008). Every endpoint has a test that tries to reach another organization's data.
- **One status machine, two users.** The rules for who may move an order where are one pure function in the shared package. The API enforces it and the UI uses it to show only the buttons that work, so they cannot disagree.
- **No lost updates.** Work orders carry a version. A save from a stale screen gets a 409, and the UI explains and offers to reload instead of overwriting a colleague's change (ADR-010).
- **Buy auth, build the domain.** Better Auth handles passwords, sessions, organizations and invitations (ADR-006). We spent our time on work orders, not on password resets.

## Problems we hit, and what we did

### One person, two organizations

Better Auth lets a user belong to several organizations, and the session says which one is active. Our app assumed one. The bug bash found what that meant: an owner who accepted an invitation to a second organization was silently moved into it, and after the next sign-in they were back in the first, with no way to reach the second.

We weighed building an organization switcher against a rule. A switcher touches auth, every cached query and the app shell, just before release, for a case none of our users have. We chose the rule: an account belongs to one organization. An invitation to an email that is already a member elsewhere is refused, without naming the other organization (ADR-012).

### Rate limits behind proxies

Sign-up and demo creation are rate limited per client address. In production every request passes several proxies, so the API sees the proxies' address unless it reads `X-Forwarded-For`. Read too far to the left, and a client can set the header itself and pick a fresh bucket for every request.

The API trusts a fixed number of hops (`TRUST_PROXY_HOPS`). We first set it to two, Vercel and Render, and three curl tests in production looked right. A review after the release repeated the calls more times and saw the count jump: Render also has Cloudflare in front of it, so the address was one of Cloudflare's and visitors shared it. Our tests could not see it, because they run without the real proxies.

We corrected the number and the check in [DEPLOY.md](DEPLOY.md), and stopped relying on the address alone. Wrong passwords are now also limited per account, and the number of demo organizations has a ceiling.

### The last owner

Removing members raised a rule that sounds simple: an organization must keep at least one owner. Checking "is there another owner?" and then updating is not enough when two owners demote each other at the same moment, because both checks pass. The check and the change now run in a transaction that locks the organization row, and an integration test fires both requests at once.

### A demo on free hosting

We wanted visitors to try every role without signing up, but without seeing each other's changes. Each visitor gets their own organization, created from the same generator as the development seed.

- **No scheduler on the free tier:** demos older than 24 hours are deleted the next time someone starts one.
- **No demo passwords:** the three demo users sign in with a password derived from the server secret, so none is stored or shown.
- **Rate limited**, because each demo writes a whole organization.
- **Start time:** the first version took about five seconds to create. We measured each step, found most of the time in inserting the timeline events, and cut the sample data to what fills every view. It now takes two to four seconds.

### Previews that touched production

Vercel builds a preview for every pull request. Because of the `/api` rewrite, those previews talked to the production API. Preview builds now start MSW with sample data, and any `/api` request without a mock is answered in the browser, so a preview never reaches the real API. A production build never mocks, and there is a test for that rule.

### Keyboard focus in panels

Forms open as panels over a list. After saving, focus should return to the button that opened the panel. It often landed on the page body instead: the route changed at once, but the panel's focus trap stayed mounted for a frame or two and pulled focus back. A small helper now retries each frame until focus settles, and the accessibility pass covers it.

## Results

- **A working product** with five roles, deployed on free tiers.
- **About 440 automated tests:**
  - unit tests;
  - integration tests against a real Postgres;
  - component tests on the same mocks as development;
  - Playwright end-to-end tests of the critical chain, from the office through the technician to the customer.
- **Lighthouse 100** on mobile and desktop for the public pages, and an axe check in CI.
- **The API list endpoint answers in about 22 ms** with 1 000 orders ([performance.md](performance.md)).
- **A security review** with every finding fixed or tracked ([security.md](security.md)).

## What we would do differently

- **Version every shared row from the start.** Work orders have optimistic locking, but customers and machines do not yet: two people editing the same customer at once still means the last save wins.
- **Searchable pickers.** Pickers load the first 100 customers, machines or technicians into a plain select. That is fine for a small company and marked as a shortcut in the code, but it is the first thing to change as lists grow.
- **Transactions around sign-up.** Sign-up creates the user, then the organization, in two steps. A failure in between leaves an account without an organization. It is marked in the code and has not happened, but one transaction would be cleaner.
- **Cold starts.** The free API host sleeps, so the first request after a quiet period can take up to a minute. We show a "waking up" banner, but a paid instance is the real fix.
