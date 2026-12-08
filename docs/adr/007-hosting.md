# ADR-007: Hosting on Vercel, Render and Neon with a rewrite proxy

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

We want a live demo without paying for hosting. Auth uses an HTTP-only session cookie. If the browser talks to the frontend and the API on two different domains, the cookie becomes third-party, and browsers increasingly block those.

## Decision

- **Web:** Vercel (free) serves the Vite build.
- **API:** Render free web service.
- **Database:** Neon free PostgreSQL.
- **Proxy:** a Vercel rewrite sends `/api/*` to the Render service, so the browser only ever sees the Vercel domain and the cookie stays first-party.

## Alternatives considered

- **API on its own domain with `SameSite=None` cookies:** cross-site cookies are unreliable in modern browsers.
- **Tokens in localStorage:** avoids the cookie problem but exposes tokens to XSS.
- **One platform for everything (for example Railway or Fly.io):** simpler, but no free tier that fits our needs at the time of writing.
- **Buying a domain and using subdomains:** works well, but costs money. It remains our fallback.

## Consequences

- Render's free service sleeps after inactivity, so the first request can take about a minute. We show a "waking up the server" banner and explain it in the README.
- Free-tier terms can change. Docker Compose locally and Prisma migrations keep a move to another host small.
- The proxy setup is verified in the auth spike (FO-007) before anything depends on it.
