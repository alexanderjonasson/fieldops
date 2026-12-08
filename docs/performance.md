# Performance

The targets from the project plan (section 13). This file says how each one is measured, and records the results.

| Target                                        | How it is measured            | Latest result   |
| --------------------------------------------- | ----------------------------- | --------------- |
| Initial JavaScript under 250 KB gzip          | `npm run check:bundle`, in CI | 151 KB ✅       |
| API list with 1 000 orders under 300 ms (p95) | `npm run perf:api`, by hand   | 8 ms at most ✅ |
| No unbounded lists (`pageSize` at most 100)   | the shared contract           | ✅              |
| Lighthouse 90+ desktop, 80+ mobile            | Lighthouse, by hand (below)   | 100 / 100 ✅    |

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
npm run dev:api        # in another terminal
npm run perf:api
```

**What it does**

- It signs up a new organization, creates 3 customers and 1 000 work orders through the API, and warms up.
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
- `PERF_ORDERS` and `PERF_RUNS` change the number of orders and of requests per scenario.
- `PERF_WEB_ORIGIN` (default `http://localhost:5173`) must match the API's `WEB_ORIGIN`, which sign-up checks.
- They are read from the shell, not from `.env`.
- The script refuses any host other than localhost, so it can never seed a shared or production database.

It is not in CI. Timings on shared runners vary too much to fail a build on.

## Lighthouse

```sh
npx lighthouse https://fieldops-drab-three.vercel.app/sign-in                  # mobile
npx lighthouse https://fieldops-drab-three.vercel.app/sign-in --preset=desktop
```

- **Which page:** `/sign-in`, the page every visitor lands on.
- **Signed-in pages:** Lighthouse can't reach them without a session. Their code loads as separate chunks after sign-in (see code splitting below).
- **Warm server:** call `/api/health` first, so a sleeping Render instance doesn't count.
- **Chrome DevTools works too:** F12 → Lighthouse.
- **Not a dependency:** Lighthouse runs through `npx`, so nothing is added to the repo.

## Code splitting (FO-061)

- **First download:** `index.html` loads React, the router, TanStack Query, the shared Zod schemas and the sign-in and sign-up pages.
- **Separate chunks:** every signed-in page (`app/pages.ts`) and both layouts (`app/root.tsx`) load on first use.
- **While a page loads,** `PageLoading` shows a skeleton inside the layout. The customer edit panel loads without a fallback, so the list behind it stays on screen.

## Results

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

**Caveats**

- These are local numbers, without network latency.
- In production, the API on Render and the database on Neon are in different networks. That adds a round trip per query, but should stay well under 300 ms on a warm server.
- A cold start on Render's free plan is exempt from the targets (US-41).
- The seed is the script's own until Niklas's realistic data seed (FO-056) lands.
