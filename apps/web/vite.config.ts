import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Vercel sets VERCEL_ENV during the build: previews answer /api from MSW (FO-048, ADR-009).
    __VERCEL_ENV__: JSON.stringify(process.env.VERCEL_ENV ?? ""),
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  server: {
    // Same origin in dev as in production (Vercel rewrite, ADR-007): the session cookie stays first-party.
    // API_PROXY_TARGET lets the E2E run use its own API port (e2e/playwright.config.ts).
    proxy: { "/api": process.env.API_PROXY_TARGET ?? "http://localhost:3000" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
