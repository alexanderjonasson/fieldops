import { execSync } from "node:child_process";
import path from "node:path";
import type { TestProject } from "vitest/node";

/** Runs once before the integration tests: brings the test database up to the latest migration. */
export default function setup(project: TestProject) {
  const databaseUrl = project.config.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("The integration project must set env.DATABASE_URL");

  // Tests empty every table. Refuse anything that does not look like a test database, so a
  // wrong TEST_DATABASE_URL can never wipe dev or production data.
  const databaseName = new URL(databaseUrl).pathname.slice(1);
  if (!databaseName.endsWith("_test")) {
    throw new Error(`Integration tests need a database named *_test, got "${databaseName}"`);
  }

  // prisma.config.ts prefers DATABASE_URL_UNPOOLED, so drop it: only the test URL may be used.
  const { DATABASE_URL_UNPOOLED: _unpooled, ...parentEnv } = process.env;
  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(import.meta.dirname, "../.."),
    env: { ...parentEnv, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
}
