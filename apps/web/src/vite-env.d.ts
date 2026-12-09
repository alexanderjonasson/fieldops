/// <reference types="vite/client" />

/** Vercel's VERCEL_ENV at build time, or "" outside Vercel (vite.config.ts). */
declare const __VERCEL_ENV__: string;

interface ImportMetaEnv {
  /** "true" starts MSW in the browser. `npm run dev:mock` does the same locally. */
  readonly VITE_API_MOCKING?: string;
}
