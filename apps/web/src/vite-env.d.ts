/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" starts MSW in the browser. `npm run dev:mock` does the same locally. */
  readonly VITE_API_MOCKING?: string;
}
