import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "./app/routes";
import { ServerWakingBanner } from "./features/health/server-waking-banner";

const router = createBrowserRouter(routes);

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      <ServerWakingBanner />
    </>
  );
}
