# ADR-012: An account belongs to one organization

- **Status:** Accepted
- **Date:** 2026-12-09
- **Deciders:** Alexander, Niklas

## Context

Better Auth's organization plugin lets a user be a member of several organizations, and the session's `activeOrganizationId` says which one a request acts in (ADR-006). The rest of FieldOps assumes one:

- Every sign-in sets the active organization to the user's oldest membership (`apps/api/src/auth.ts`).
- `/me`, `req.actor` and the web app all have exactly one organization.
- The app has no organization switcher.

The bug bash (FO-064) found what this means in practice (#129, FO-071). Someone who already owns an organization could accept an invitation to a second one. Their session moved to the new organization without a word. After the next sign-in they were back in the first one, and the second was out of reach, although its members page listed them.

## Decision

A FieldOps account belongs to exactly one organization in v1. Someone who works for two companies uses one email per company.

- **Creating an invitation** for an email that is already a member of another organization fails with a field error: "Already belongs to another organization. An account can belong to one organization." It does not name the other organization.
- **Accepting** while already a member of an organization fails with 403. This covers invitations created before this rule, and a race between two invitations.
- **The accept page** tells a signed-in user with the invited email that they already belong to an organization, and links back to it, instead of offering Join.
- Sign-up through an invitation is unchanged: a new account has no organization yet.

## Alternatives considered

- **Several organizations with a switcher:** this is what Better Auth supports. It needs a switcher in the app shell, sign-in that remembers the last organization, and every cached query keyed by organization, so that one organization's data never shows in another. That is a cross-cutting change to auth, caching and the UI just before v1.0.0, for a case none of our users (small service companies) has asked for.
- **Leave it as it is:** it silently locks people out of an organization they belong to.

## Consequences

- No user can end up in an organization they cannot reach.
- An admin learns that an email has an account in some FieldOps organization, but not which one. We accept that: sign-up already says "already has an account" to anyone with an invitation link.
- A member removed from their organization (FO-057) has no organization, and `/me` is then 401. Decided in FO-057: removing signs them out and keeps their account. They sign in from a new invitation link and accept it, which needs only a session.
- Moving to several organizations later means a new ADR that supersedes this one, the switcher described above, and removing the two checks in `modules/invitations/service.ts`.
