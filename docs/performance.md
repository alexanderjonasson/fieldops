# Performance

The targets from the project plan (section 13). This file says how each one is measured, and records the results.

| Target                                        | How it is measured            | Latest result    |
| --------------------------------------------- | ----------------------------- | ---------------- |
| Initial JavaScript under 250 KB gzip          | `npm run check:bundle`, in CI | 151 KB ✅        |
| API list with 1 000 orders under 300 ms (p95) | `npm run perf:api`, by hand   | 22 ms at most ✅ |
| No unbounded lists (`pageSize` at most 100)   | the shared contract           | ✅               |
| Lighthouse 90+ desktop, 80+ mobile            | Lighthouse, by hand (below)   | 100 / 100 ✅     |

## Bundle size: `npm run check:bundle`

```sh
npm run build -w @fieldops/web
npm run check:bundle
```

- **What counts:** the JavaScript that `index.html` loads, meaning its module scripts and modulepreload links. Chunks that code-split routes load later do not count.
- **Compression:** gzip at the default level, like most servers.
- **CI:** the "Lint, typecheck and test" job builds the web app and fails if the total is over budget.

## API timing: `npm run perf:api`

```sh
npm run db:up
npm run db:seed        # once: the seeded organization with 1 000 work orders
npm run dev:api        # in another terminal
npm run perf:api
```

**What it does**

- It signs in as the seeded dispatcher (`npm run db:seed`, below), only reads, and warms up.
- Then it sends 50 requests to each list scenario and prints p50, p95 and max for each.
- It exits with an error if any p95 is 300 ms or more.

**Scenarios**

- the default list
- a status filter and a customer filter
- search by title and by number
- oldest first
- the last page
- a page of 100

**Settings**

- `PERF_API_URL` (default `http://localhost:3000`) points it at another local API.
- `PERF_RUNS` changes the number of requests per scenario. For more orders, seed with `SEED_ORDERS`.
- `PERF_EMAIL` signs in as another seeded user, and `SEED_PASSWORD` must match the seed's.
- `PERF_WEB_ORIGIN` (default `http://localhost:5173`) must match the API's `WEB_ORIGIN`, which sign-in checks.
- They are read from the shell, not from `.env`.
- The script refuses any host other than localhost.

It is not in CI. Timings on shared runners vary too much to fail a build on.

## Seed data: `npm run db:seed` (FO-056)

One organization, "Nordic Service AB", with a year of realistic history:

- **People:** an owner, an admin, 2 dispatchers and 8 technicians. All have the password `fieldops-seed` (`SEED_PASSWORD` changes it). For example:
  - Anna Lind (owner): `anna.lind@seed.fieldops.test`
  - Maria Holm (dispatcher): `maria.holm@seed.fieldops.test`
  - Ali Karimi (technician): `ali.karimi@seed.fieldops.test`
- **Customers and machines:** 40 customers (2 archived) and 1 to 5 machines each, with models, serial numbers and locations.
- **Work orders:** 1 000 by default (`SEED_ORDERS` changes it).
  - Mostly invoiced when older than a month, mostly open this week.
  - Each one has events that follow the status machine, a checklist (all done when completed) and time entries.

**Behaviour**

- **Deterministic:** the same size gives the same names, statuses and dates. Only the IDs change.
- **Running it again** replaces the seeded organization and its users, and leaves other data alone.
- **It refuses any database that is not on localhost**, and `NODE_ENV=production`.
- **Customer users** come with FO-036, which adds the link to a customer.
- **Tests:** `apps/api/src/db/seed-data.test.ts` checks that every history is a valid path through the status machine.

## Lighthouse

```sh
npx lighthouse https://fieldops-drab-three.vercel.app/sign-in                  # mobile
npx lighthouse https://fieldops-drab-three.vercel.app/sign-in --preset=desktop
```

- **Which pages:** `/`, the landing page, and `/sign-in`.
- **Signed-in pages:** Lighthouse can't reach them without a session. Their code loads as separate chunks after sign-in (see code splitting below).
- **Warm server:** call `/api/health` first, so a sleeping Render instance doesn't count.
- **Chrome DevTools works too:** F12 → Lighthouse.
- **Not a dependency:** Lighthouse runs through `npx`, so nothing is added to the repo.

## Code splitting (FO-061)

- **First download:** `index.html` loads React, the router, TanStack Query, the shared Zod schemas and the sign-in and sign-up pages.
- **Separate chunks:** every signed-in page (`app/pages.ts`) and both layouts (`app/root.tsx`) load on first use.
- **While a page loads,** `PageLoading` shows a skeleton inside the layout. The customer edit panel loads without a fallback, so the list behind it stays on screen.

## Results

**2026-12-11, v1.0.0: the new landing page (#160) and the Zod fix (#159)**

Production, Lighthouse 13.8, warm server.

| Page       | Performance mobile | Performance desktop | Accessibility | Best practices | SEO |
| ---------- | -----------------: | ------------------: | ------------: | -------------: | --: |
| `/`        |   99 (median of 3) |                 100 |           100 |             96 | 100 |
| `/sign-in` |                100 |                 100 |           100 |             96 | 100 |

- **Best practices 92 → 96:** the Zod CSP report is gone. The 401 from the session check and the missing source maps are left, as before.
- **Landing page on mobile:** three runs scored 99, 99 and 100. The page now has a screenshot as its largest element, and LCP was 2.2 s in two runs and 0.9 s in the third. Nothing shifts (CLS 0).

**2026-12-11, after the redesign (#157)**

Production, Lighthouse 13.8, warm server.

| Page       | Performance mobile | Performance desktop | Accessibility | Best practices | SEO |
| ---------- | -----------------: | ------------------: | ------------: | -------------: | --: |
| `/`        |   99 (median of 3) |                 100 |           100 |             92 | 100 |
| `/sign-in` |                100 |                 100 |           100 |             92 | 100 |

- **Landing page on mobile:** three runs scored 89, 99 and 100. The 89 came from a 541 ms task that Lighthouse attributes to no script, a cold start, not our code. LCP is 1.2 s, and nothing shifts (CLS 0).
- **Best practices 96 → 92:** Lighthouse 13.8 also counts Chrome's "issues". Zod 4 checks once whether `new Function` is allowed, to compile faster validators, and our CSP blocks it. The check is caught and Zod falls back, so nothing breaks, but Chrome reports it as a CSP issue. `z.config({ jitless: true })` skips the check.
- **Still left as before:** the expected 401 from the session check, no source maps in production, and about 150 ms of render-blocking CSS on mobile.

**2026-12-08**

- **Setup:** measured locally on Windows 11, with Node 24, Postgres 17 in Docker and the API started with `npm run start`. The code was from #98: work orders, checklist and time entries.
- **Bundle:** the main build had one chunk, `index.js`: 679 KB raw and 201 KB gzip. That leaves 49 KB of headroom. Code splitting the routes (FO-061) will lower it.
- **Bundle after FO-061:** the first download is 151 KB gzip, down from 194 KB on `main` at the time. The largest page chunk is the order detail page at 5.5 KB gzip.

**Lighthouse, `/sign-in`, Lighthouse 13.7**

| Run                                  | Performance mobile | Performance desktop | Accessibility | Best practices | SEO |
| ------------------------------------ | -----------------: | ------------------: | ------------: | -------------: | --: |
| Production, before FO-061            |                100 |                 100 |           100 |             96 |  82 |
| Local production build, after FO-061 |                100 |                 100 |           100 |             96 | 100 |

- **Mobile LCP:** 1.2 s in production before FO-061, and 0.8 s locally after it. Local runs have no network latency, so the two aren't directly comparable. The scores are.
- **SEO 82 → 100:** a meta description, and a real `robots.txt` (before, `/robots.txt` returned `index.html`).
- **Best practices 96:** these findings are left as they are:
  - The 401 in the console is the session check on the sign-in page, so it is expected.
  - There are no source maps in production, so the source isn't published.
- **Also left:** 11 KB of render-blocking CSS, worth about 150 ms on mobile. Inlining it would complicate the build for little gain.
- **API, 1 000 orders, 50 requests each:**

| Scenario         | p50 ms | p95 ms | max ms |
| ---------------- | -----: | -----: | -----: |
| default list     |      5 |      7 |      7 |
| status filter    |      5 |      6 |      7 |
| customer filter  |      5 |      6 |      6 |
| search by title  |      6 |      8 |     10 |
| search by number |      6 |      7 |      8 |
| oldest first     |      5 |      6 |      9 |
| last page (50)   |      5 |      6 |      7 |
| page of 100      |      5 |      6 |      7 |

**API with the seed (FO-056), 1 000 orders, 50 requests each**

Same machine, `npm run dev:api`. The orders now have machines, assignees, events, checklists and time entries, so each row joins more data than the script's own orders did.

| Scenario         | p50 ms | p95 ms | max ms |
| ---------------- | -----: | -----: | -----: |
| default list     |      8 |     10 |     13 |
| status filter    |      8 |     10 |     12 |
| customer filter  |      8 |      9 |     10 |
| search by title  |     12 |     14 |     17 |
| search by number |     13 |     18 |     19 |
| oldest first     |      9 |     11 |     11 |
| last page (50)   |     12 |     14 |     15 |
| page of 100      |     16 |     22 |     22 |

**Caveats**

- These are local numbers, without network latency.
- In production, the API on Render and the database on Neon are in different networks. That adds a round trip per query, but should stay well under 300 ms on a warm server.
- A cold start on Render's free plan is exempt from the targets (US-41).
- From FO-056 the script measures the seeded organization instead of its own simple orders.
