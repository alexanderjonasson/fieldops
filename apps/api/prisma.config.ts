import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// One .env in the repo root is shared by Docker Compose and the API.
config({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Plain lookup instead of env(): `prisma generate` (postinstall) must work
    // without a database URL, e.g. on a clean clone or in CI lint jobs.
    // Migrations need a direct connection on Neon (no pooler), so the unpooled URL wins when set.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "",
  },
});
