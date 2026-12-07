import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Fake values so modules can load without a .env. Nothing here connects to a database.
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
      BETTER_AUTH_URL: "http://localhost:3000",
      WEB_ORIGIN: "http://localhost:5173",
    },
  },
});
