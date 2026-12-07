# Spike FO-007: Better Auth with Express 5 and a session cookie

- **Date:** 2026-12-07
- **Question:** Does Better Auth (organization plugin) work with Express 5, Prisma 7 and our schema, with an HTTP-only session cookie, when the web app calls the API through a proxy?
- **Answer so far:** Yes for the API side. The browser check through the Vite proxy is still open (see below).

## Setup

- `better-auth` 1.7, `prismaAdapter(prisma, { provider: "postgresql" })` with the schema from FO-003. No field or model mapping needed: Prisma model names are singular and `@@map` handles the plural table names.
- Handler mounted at `app.all("/api/auth/{*any}", toNodeHandler(auth))` **before** `express.json()`. Express 5 needs the named wildcard.
- `trustedOrigins: [WEB_ORIGIN]`. Through a proxy the browser still sends `Origin: http://localhost:5173`, so the web origin must be trusted, not only the API URL.
- Spike endpoint `GET /api/me` uses `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`.

## Verified locally (curl, `Origin: http://localhost:5173` to emulate the proxy)

| Check                                       | Result                                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/auth/ok`                          | 200                                                                                            |
| `GET /api/me` without cookie                | 401                                                                                            |
| Sign-up with email and password             | 200, user created                                                                              |
| Sign-in                                     | 200, `Set-Cookie: better-auth.session_token=…; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` |
| `GET /api/me` with cookie                   | 200, user and session                                                                          |
| Wrong password                              | 401                                                                                            |
| Sign-in with `Origin: https://evil.example` | 403 `INVALID_ORIGIN`                                                                           |
| Sign-out, then `GET /api/me`                | 401                                                                                            |
| Create organization                         | 200, creator becomes `owner` member, session gets `activeOrganizationId`                       |

## Not verified yet

- **Browser sign-in through the Vite dev proxy.** Needs `apps/web` (FO-002 part B). Expected config: `server.proxy: { "/api": "http://localhost:3000" }`. Cookie is `SameSite=Lax` on the web origin, so it should just work. To check: sign in from the web app and see the cookie under `localhost:5173` in DevTools.
- **Production through the Vercel rewrite** (FO-019): `BETTER_AUTH_URL` must be the public web URL, and the cookie gets the `Secure` flag over HTTPS.

## Consequences for ADR-006

- Keep auth on the same origin as the web app (proxy in dev, Vercel rewrite in prod). No CORS and no `SameSite=None` needed.
- Every environment needs `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `WEB_ORIGIN`.
- `GET /api/me` is replaced by `req.actor` middleware in FO-011.
