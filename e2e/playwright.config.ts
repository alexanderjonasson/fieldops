import { defineConfig, devices } from "@playwright/test";

// Own ports, so an E2E run never talks to a dev server or dev database that happens to be running.
const apiPort = 3100;
const webPort = 5190;
const webOrigin = `http://localhost:${webPort}`;
const databaseUrl =
  process.env.E2E_DATABASE_URL ?? "postgresql://fieldops:fieldops@localhost:5432/fieldops_e2e";

const apiEnv = {
  DATABASE_URL: databaseUrl,
  // Prisma prefers this one for migrations: set it too, so a value in the root .env can never win.
  DATABASE_URL_UNPOOLED: databaseUrl,
  PORT: String(apiPort),
  // Test-only secret: the E2E database holds nothing but throwaway test users.
  BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-0000",
  BETTER_AUTH_URL: webOrigin,
  WEB_ORIGIN: webOrigin,
  LOG_LEVEL: "warn",
};

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: webOrigin,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      name: "API",
      // Migrations first: `migrate deploy` also creates the database if it is missing.
      command: "npm run db:deploy -w @fieldops/api && npm run start -w @fieldops/api",
      cwd: "..",
      url: `http://localhost:${apiPort}/api/health`,
      env: apiEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      name: "Web",
      // A production build, like on Vercel. preview reuses the dev server's /api proxy.
      command: `npm run build -w @fieldops/web && npm run preview -w @fieldops/web -- --port ${webPort} --strictPort`,
      cwd: "..",
      url: webOrigin,
      env: { API_PROXY_TARGET: `http://localhost:${apiPort}` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
