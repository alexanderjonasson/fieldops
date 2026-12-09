/** What decides whether a build answers /api from MSW instead of the API (ADR-009). */
export type MockingEnv = {
  /** Vite's mode: "mock" for `npm run dev:mock`. */
  mode: string;
  /** VITE_API_MOCKING: "true" turns mocking on by hand. */
  apiMocking: string | undefined;
  /** Vercel's VERCEL_ENV at build time: "production", "preview" or "development". */
  vercelEnv: string;
};

/**
 * Mocking runs for `npm run dev:mock`, with VITE_API_MOCKING=true, and on every Vercel preview
 * deployment, so each pull request gets a link that works without a backend (FO-048).
 * A Vercel production build never mocks, whatever else is set.
 */
export const shouldMock = ({ mode, apiMocking, vercelEnv }: MockingEnv) =>
  vercelEnv !== "production" &&
  (mode === "mock" || apiMocking === "true" || vercelEnv === "preview");
