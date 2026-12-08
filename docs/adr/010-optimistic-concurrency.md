# ADR-010: Optimistic concurrency with a `version` column

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Alexander, Niklas

## Context

A dispatcher and a technician can edit the same work order at the same time. Without protection, the last save silently overwrites the other person's change, for example a status update.

## Decision

Mutable rows that several people edit (starting with work orders) have an integer `version`. Clients send the version they read. The update runs as `UPDATE … WHERE id = ? AND version = ?` and increments `version`. If no row is updated, the API returns **409** with code `VERSION_CONFLICT` (see ADR-008), and the UI asks the user to reload.

## Alternatives considered

- **Last write wins:** no code, but silent data loss.
- **Pessimistic locking (`SELECT … FOR UPDATE` held while editing):** locks rows while someone has a form open, which does not fit a web app.
- **`updatedAt` timestamp as the version:** works, but timestamp precision and clock issues make an integer simpler.

## Consequences

- Every update endpoint for these resources needs the version in its schema and a conflict test.
- Conflicts are visible to users instead of hidden, which is the honest outcome.
