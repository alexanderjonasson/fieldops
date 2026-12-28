# Deploy

Production runs on free tiers (ADR-007):

| Part             | Host                    | Deploys when                                                                                           |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Web (`apps/web`) | Vercel                  | Every push to `main` (Vercel GitHub integration). Pull requests get preview URLs with sample data.     |
| API (`apps/api`) | Render free web service | After CI passes on `main`: the Deploy workflow migrates the database, then calls Render's deploy hook. |
| Database         | Neon free Postgres      | Migrations run in the Deploy workflow with `prisma migrate deploy`.                                    |

The browser only talks to the Vercel domain. `apps/web/vercel.json` rewrites `/api/*` to Render, so the session cookie stays first-party.

```
browser ── https://<app>.vercel.app ──┬── static files (Vercel)
                                      └── /api/* ──rewrite──► https://fieldops-api-9kc2.onrender.com ──► Neon
```

## Preview deployments (FO-048)

Every pull request gets a Vercel preview link that works without a backend (ADR-009). Vercel sets `VERCEL_ENV=preview` during the build, `apps/web/vite.config.ts` passes it to the app, and the app then starts MSW with the sample data from `apps/web/src/mocks/`. Anything under `/api` without a mock handler answers 503 in the browser, so a preview never reaches the production API behind the `/api` rewrite. Nothing needs to be set in Vercel.

A production build (`VERCEL_ENV=production`) never starts MSW, even if `VITE_API_MOCKING` is set (`apps/web/src/mocks/mocking.ts`).

To try a preview build locally: `VERCEL_ENV=preview npm run build -w @fieldops/web`, then `npx vite preview apps/web`.

## Environment variables

| Variable                 | Where                                    | Value                                              |
| ------------------------ | ---------------------------------------- | -------------------------------------------------- |
| `DATABASE_URL`           | Render                                   | Neon **pooled** connection string                  |
| `DATABASE_URL_UNPOOLED`  | GitHub secret (environment `production`) | Neon **direct** connection string, for migrations  |
| `BETTER_AUTH_SECRET`     | Render                                   | New random secret, never the local one             |
| `BETTER_AUTH_URL`        | Render                                   | The Vercel URL, e.g. `https://fieldops.vercel.app` |
| `WEB_ORIGIN`             | Render                                   | The same Vercel URL                                |
| `NODE_ENV`               | Render                                   | `production`                                       |
| `TRUST_PROXY_HOPS`       | Render                                   | `4`, see below                                     |
| `NODE_VERSION`           | Render                                   | `24`                                               |
| `RENDER_DEPLOY_HOOK_URL` | GitHub secret (environment `production`) | From Render: Settings → Deploy Hook                |

The API validates its variables at startup (`apps/api/src/lib/env.ts`) and refuses to start if one is missing or invalid.

## Client IP and rate limits (FO-055)

Rate limits key on the client IP. The API reads it `TRUST_PROXY_HOPS` entries in from the right of `X-Forwarded-For` (Express `trust proxy`), because the leftmost entries can be set by the client. Better Auth gets the same address through the `x-fieldops-client-ip` header (`apps/api/src/lib/client-ip.ts`).

Render has Cloudflare in front of it, so a request passes Vercel, Cloudflare and two hops inside Render: `4`. With the earlier value `2` the address was Cloudflare's, which all visitors share. The hosts can change this without notice, so check it again now and then.

Check the value after a deploy, with the sign-up limit (10 per hour). Each request answers 400, but it counts and the response has a `RateLimit` header with `r=` (requests left):

```sh
curl -si -X POST https://<vercel-url>/api/v1/sign-up -H "Origin: https://<vercel-url>" -H "Content-Type: application/json" -d "{}" | grep -i ratelimit
```

1. Run it five times: `r` goes down by one each time. If it jumps up and down, `TRUST_PROXY_HOPS` is too low: the address is one of several proxies. `pk=` in the `RateLimit-Policy` header identifies the bucket and must stay the same.
2. Run it once more with `-H "X-Forwarded-For: 1.2.3.4"`: `r` keeps going down. If it starts over, `TRUST_PROXY_HOPS` is too high and clients can pick their own bucket.
3. Run it from another network, for example a phone hotspot: `r` starts over at 9. If it keeps going down, `TRUST_PROXY_HOPS` is too low and every client shares the proxy's bucket.

## Security headers (FO-055)

- **Web:** `apps/web/vercel.json` sets a Content Security Policy (only the app's own scripts, styles, fonts and API), `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. Vercel adds HSTS. Check with `curl -sI https://<vercel-url>/`, and in the browser console there should be no CSP errors. The CSP also blocks the Vercel toolbar on preview deployments.
- **API:** helmet sets its default headers and removes `X-Powered-By`. Check with `curl -sI https://<vercel-url>/api/health`.

## Render service settings

- **Root directory:** empty (repo root, so npm workspaces resolve)
- **Build command:** `npm ci`
- **Start command:** `npm run start -w @fieldops/api`
- **Health check path:** `/api/health`
- **Auto-deploy:** off (the Deploy workflow triggers deploys after migrations)

## Vercel project settings

- **Root directory:** `apps/web`
- **Framework preset:** Vite
- Install and build commands: defaults (Vercel detects the npm workspace from the root lockfile)

## Known limits

- Neon's free database sleeps when idle too. The Deploy workflow tries up to three times if it does not answer (P1001). If all three fail, nothing is deployed: run the failed job again under Actions.
- Render's free service sleeps after 15 minutes without traffic. The first request after that takes about a minute.
- The API runs TypeScript through `tsx` instead of a compiled build, because `packages/shared` is TypeScript source (ADR-002). It costs a little startup time. A bundling step can replace it later.
- Migrations run before the new API version starts, so a migration must work with the old code too (add columns first, remove them in a later release).
