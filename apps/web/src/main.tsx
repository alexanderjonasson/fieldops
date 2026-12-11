// First, so the Zod setting is in place before any module parses a schema.
import "./zod-config";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { shouldMock } from "./mocks/mocking";
import { createQueryClient } from "./shared/api/query-client";

// Mock mode answers /api from MSW, so the UI works without the API: `npm run dev:mock`
// locally, and every Vercel preview deployment (FO-048).
const isMocking = shouldMock({
  mode: import.meta.env.MODE,
  apiMocking: import.meta.env.VITE_API_MOCKING,
  vercelEnv: __VERCEL_ENV__,
});

async function enableMocking() {
  if (!isMocking) return;
  const { worker } = await import("./mocks/browser");
  // Unmocked requests (Vite assets) go to the network as usual. /api never does: see browser.ts.
  await worker.start({ onUnhandledFrame: "bypass" });
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element #root not found");
}

const queryClient = createQueryClient();

void enableMocking().then(() => {
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
});
