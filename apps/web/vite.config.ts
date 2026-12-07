import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin in dev as in production (Vercel rewrite, ADR-007): the session cookie stays first-party.
    proxy: { "/api": "http://localhost:3000" },
  },
  test: {
    environment: "jsdom",
  },
});
