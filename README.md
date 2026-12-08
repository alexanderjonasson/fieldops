# FieldOps

Service-order management for small service companies: dispatchers create and assign work orders, technicians complete them on their phones, and customers follow their machines and orders in a portal.

Built by a two-person team as a portfolio project, using the workflow of a professional development team: issues, pull requests, code review, CI and sprints.

**Status:** Sprint 0, setting up the project. Live demo, architecture and screenshots will follow.

React · TypeScript · Express · PostgreSQL · Prisma

## Getting started

Requires Node 24 (see `.nvmrc`) and Docker.

```sh
npm install                # also generates the Prisma client
cp .env.example .env       # defaults match docker compose
npm run db:up              # start Postgres (waits until healthy)
npm run db:migrate         # apply migrations (prisma migrate dev)
npm run db:seed            # optional: a demo organization with 1 000 work orders
npm run dev:api            # API on http://localhost:3000
```

Other database scripts: `npm run db:down` stops the container (data is kept in the `pgdata` volume), and `npm run db:studio -w @fieldops/api` opens Prisma Studio. The schema lives in `apps/api/prisma/schema.prisma`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work, [PROJECT_STATUS.md](PROJECT_STATUS.md) for where the project stands and [docs/adr](docs/adr/README.md) for architecture decisions.
