import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { createQueryClient } from "./shared/api/query-client";

// Mock mode answers /api/v1 from MSW, so the UI works without the API:
// `npm run dev:mock` locally, or VITE_API_MOCKING=true for preview deployments (FO-048).
const isMocking = import.meta.env.MODE === "mock" || import.meta.env.VITE_API_MOCKING === "true";

async function enableMocking() {
  if (!isMocking) return;
  const { worker } = await import("./mocks/browser");
  // Unmocked requests (Vite assets, /api/auth) go to the network as usual.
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
