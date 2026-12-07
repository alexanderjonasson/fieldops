# Deploy

Production runs on free tiers (ADR-007):

| Part             | Host                    | Deploys when                                                                                           |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Web (`apps/web`) | Vercel                  | Every push to `main` (Vercel GitHub integration). Pull requests get preview URLs.                      |
| API (`apps/api`) | Render free web service | After CI passes on `main`: the Deploy workflow migrates the database, then calls Render's deploy hook. |
| Database         | Neon free Postgres      | Migrations run in the Deploy workflow with `prisma migrate deploy`.                                    |

The browser only talks to the Vercel domain. `apps/web/vercel.json` rewrites `/api/*` to Render, so the session cookie stays first-party.

```
browser ── https://<app>.vercel.app ──┬── static files (Vercel)
                                      └── /api/* ──rewrite──► https://fieldops-api-9kc2.onrender.com ──► Neon
```

## Environment variables

| Variable                 | Where                                    | Value                                              |
| ------------------------ | ---------------------------------------- | -------------------------------------------------- |
| `DATABASE_URL`           | Render                                   | Neon **pooled** connection string                  |
| `DATABASE_URL_UNPOOLED`  | GitHub secret (environment `production`) | Neon **direct** connection string, for migrations  |
| `BETTER_AUTH_SECRET`     | Render                                   | New random secret, never the local one             |
| `BETTER_AUTH_URL`        | Render                                   | The Vercel URL, e.g. `https://fieldops.vercel.app` |
| `WEB_ORIGIN`             | Render                                   | The same Vercel URL                                |
| `NODE_ENV`               | Render                                   | `production`                                       |
| `NODE_VERSION`           | Render                                   | `24`                                               |
| `RENDER_DEPLOY_HOOK_URL` | GitHub secret (environment `production`) | From Render: Settings → Deploy Hook                |

The API validates its variables at startup (`apps/api/src/lib/env.ts`) and refuses to start if one is missing or invalid.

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

- Render's free service sleeps after 15 minutes without traffic. The first request after that takes about a minute.
- The API runs TypeScript through `tsx` instead of a compiled build, because `packages/shared` is TypeScript source (ADR-002). It costs a little startup time. A bundling step can replace it later.
- Migrations run before the new API version starts, so a migration must work with the old code too (add columns first, remove them in a later release).
