# Contributing

How we work on FieldOps. It's written for the two of us, and for anyone reading the repo to see how the project is run.

## Setup

Requires Node 24 (`.nvmrc`) and Docker.

```sh
npm install
cp .env.example .env        # then fill in BETTER_AUTH_SECRET (command in the file)
npm run db:up
npm run db:migrate
npm run db:seed             # optional: realistic data, sign in as maria.holm@seed.fieldops.test
npm run dev:api             # http://localhost:3000
npm run dev:web             # http://localhost:5173
```

No backend running? `npm run dev:web:mock` serves the API from MSW handlers.

## From issue to merge

1. **Pick an issue** from the current milestone that is assigned to you, and move it to _In progress_ on the project board. Every task has an ID (`FO-xxx`), acceptance criteria and dependencies. Don't start a task until the tasks it depends on are merged.
2. **Branch from an up-to-date `main`:** `<type>/FO-xxx-short-slug`, where type is one of `feat`, `fix`, `docs`, `chore`, `refactor` or `test`.
3. **Commit in small steps.** Write commit messages in Conventional Commits style. Only the PR title has to be exact, because the PR is squash-merged.
4. **Before pushing,** run `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` and, with the database up, `npm run test:integration`. If your Postgres volume is older than the `fieldops_test` database, create it once with `docker compose exec db createdb -U fieldops fieldops_test`.
5. **Open a PR:**
   - Title: `<type>(<scope>): <summary> (FO-xxx)`, where scope is optional (`api`, `web`, `shared`, `db`, `ci`).
   - Fill in the template and write `Closes #<issue>`.
   - Request the other developer as reviewer.
6. **Review:**
   - Every PR needs one approval, all conversations resolved and green CI. New commits dismiss an earlier approval.
   - Reviewers check the acceptance criteria, organization scoping (ADR-008), tests and readability.
   - Pair tasks also get a `/code-review` run.
7. **Merge:** squash merge. The branch is deleted automatically.

`main` is protected: no direct pushes, no force-pushes, linear history.

## Contract-first features

Features that touch both API and web start with a contract PR (label `contract`). It adds or changes the Zod schemas in `packages/shared` (ADR-004). Once it is merged:

- the API side implements the schemas and validates input with them,
- the web side builds against MSW handlers typed with the same schemas (ADR-009),

so both can be built in parallel by different people.

## Definition of Done

A task is done when:

- the acceptance criteria in the issue are met,
- new business rules and security boundaries have tests (at minimum: wrong role, other organization → 404),
- UI changes are checked with the keyboard and at a mobile width,
- docs, ADRs, `.env.example` and schemas are updated where the change affects them,
- new dependencies are justified in the PR,
- CI is green and the PR is approved and merged.

## Decisions and shortcuts

- **Decisions** that shape the codebase get an ADR in `docs/adr/` (copy `000-template.md`). An accepted ADR is never rewritten: a new one supersedes it.
- **Deliberate shortcuts** are marked in code with `// shortcut: <what and why>, replaced in FO-xxx`. If the follow-up isn't planned yet, open a tech-debt issue.

## Issues and labels

Use the issue templates: user story, task, bug report or tech debt. Labels:

- `type:*` (feature, bug, chore, docs, spike, tech-debt): also used to group the release notes.
- `area:*` (api, web, db, shared, ci): which part of the code.
- `epic:*` (E1–E5, stretch): which feature area.
- `prio:*` (must, should, could): scope priority within a milestone.
- `contract`, `blocked`, `breaking`, `retro`.

## AI assistance

We use Claude Code. Its rules for this repo are in [CLAUDE.md](CLAUDE.md). Every PR states how AI was used in the template's _AI assistance_ section. The author ticks "I understand and can explain every line" only when that is true, and is responsible for the code whoever wrote it.
