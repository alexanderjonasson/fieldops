# ADR-006: Better Auth with the organization plugin

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

FieldOps is multi-tenant. Every user belongs to an organization (a service company) with a role, staff invite colleagues and customers, and a customer user may only see their own customer's data. We need sign-up, sign-in, sessions, organizations, memberships and invitations. Writing password hashing and session handling ourselves is risky, and the result must work with Express 5, Prisma (ADR-005) and a first-party cookie through the proxy (ADR-007).

## Decision

Use **Better Auth** with email and password and its **organization plugin**, mounted in the API at `/api/auth/*`:

- Sessions are stored in the database and sent as an **HTTP-only, `SameSite=Lax` cookie** on the web app's own origin (Vite proxy in dev, Vercel rewrite in prod). No tokens in JavaScript, no CORS.
- The organization plugin owns `organizations`, `members` and `invitations`. The session's `activeOrganizationId` decides which organization a request acts in.
- Roles and permissions are defined with the plugin's access control (FO-011). An `authenticate` middleware turns the session into `req.actor` (`userId`, `organizationId`, `role`, `customerId`), and services check permissions from `req.actor`, never from the request body.
- Customer users are linked to their customer through our own `CustomerAccess` table, created when they accept an invitation (FO-036).
- `trustedOrigins` contains the web origin. Every environment sets `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `WEB_ORIGIN`.

The spike (FO-007, `docs/spikes/FO-007-auth.md`) verified sign-up, sign-in, sign-out, the cookie flags, origin checks and organization creation with this setup.

## Alternatives considered

- **Auth.js (NextAuth):** built around Next.js. Express support is less mature, and organizations would be our own code.
- **Hosted auth (Clerk, Auth0, Supabase Auth):** fast to start and has organizations, but user data lives with a third party, free tiers limit users or organizations, and we learn less about how auth works.
- **Lucia or hand-written sessions with Passport:** full control, but we would build organizations, invitations and roles ourselves, and Lucia is now a learning resource rather than a library.
- **JWT in localStorage:** see ADR-007. Exposed to XSS and hard to revoke.

## Consequences

- Better Auth owns the shape of its tables. Our schema must match what it expects, and its upgrades may need migrations.
- The auth handler must be mounted before `express.json()`, because Better Auth reads the raw body.
- Tests need a real session cookie (sign up and sign in through the handler) or a helper that creates one.
- The cookie only works if web and API share an origin. A setup without the proxy would break sign-in.
