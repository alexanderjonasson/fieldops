# Spike FO-007: Better Auth with Express 5 and a session cookie

- **Date:** 2026-12-07
- **Question:** Does Better Auth (organization plugin) work with Express 5, Prisma 7 and our schema, with an HTTP-only session cookie, when the web app calls the API through a proxy?
- **Answer:** Yes. Verified on the API side with curl, and in a real browser through the Vite dev proxy (see below). Production through the Vercel rewrite is checked in FO-019.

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

## Verified in the browser through the Vite proxy (2026-12-07)

The API (`npm run dev:api`) and web (`npm run dev:web`, `server.proxy: { "/api": "http://localhost:3000" }`) ran side by side. All requests were made with `fetch` from the page at `http://localhost:5173`, so they went through the proxy with the browser's own cookie handling. This was after FO-011, so the routes are `/api/v1/sign-up` and `/api/v1/me`.

| Check                                        | Result                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/v1/me` without cookie              | 401 `application/problem+json`                                                |
| `POST /api/v1/sign-up` (user + organization) | 201, session cookie set on `localhost:5173`                                   |
| `document.cookie` after sign-up              | empty: the cookie is `HttpOnly`, invisible to JavaScript                      |
| `GET /api/v1/me` with cookie                 | 200, role `owner`, the new organization                                       |
| `POST /api/auth/sign-out`, then `/api/v1/me` | 200, then 401                                                                 |
| Sign-in with wrong password                  | 401                                                                           |
| `POST /api/auth/sign-in/email`, `/api/v1/me` | 200, then 200 with role `owner`                                               |
| `Set-Cookie` through the proxy (curl)        | `better-auth.session_token=…; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` |
| Sign-up with `Origin: https://evil.example`  | 403 (`requireTrustedOrigin`)                                                  |

No CORS headers or `SameSite=None` were needed: the browser only ever talked to `localhost:5173`.

## Not verified yet

- **Production through the Vercel rewrite** (FO-019): `BETTER_AUTH_URL` must be the public web URL, and the cookie gets the `Secure` flag over HTTPS.

## Consequences for ADR-006

- Keep auth on the same origin as the web app (proxy in dev, Vercel rewrite in prod). No CORS and no `SameSite=None` needed.
- Every environment needs `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `WEB_ORIGIN`.
- `GET /api/me` is replaced by `req.actor` middleware in FO-011.
