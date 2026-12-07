import { defineConfig } from "vitest/config";

const integrationTests = "src/**/*.int.test.ts";

// Locally: the fieldops_test database that compose.yaml creates next to the dev database.
// In CI: TEST_DATABASE_URL points at the Postgres service. global-setup.ts checks the name.
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgresql://fieldops:fieldops@localhost:5432/fieldops_test";

export default defineConfig({
  test: {
    env: {
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
      BETTER_AUTH_URL: "http://localhost:3000",
      WEB_ORIGIN: "http://localhost:5173",
    },
    projects: [
      {
        // npm test: fast, no database. Modules load with a fake URL that is never connected to.
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: [integrationTests],
          env: { DATABASE_URL: "postgresql://test:test@localhost:5432/test" },
        },
      },
      {
        // npm run test:integration: real Postgres (`npm run db:up` locally, a service in CI).
        test: {
          name: "integration",
          include: [integrationTests],
          env: { DATABASE_URL: testDatabaseUrl },
          globalSetup: ["src/test/global-setup.ts"],
          // Files share one database and each test empties it, so they must not run in parallel.
          fileParallelism: false,
          testTimeout: 15_000,
        },
      },
    ],
  },
});
