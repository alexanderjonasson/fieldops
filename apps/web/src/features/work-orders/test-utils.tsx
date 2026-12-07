import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll } from "vitest";
import { routes } from "@/app/routes";
import { resetMockData } from "@/mocks/data";
import { handlers } from "@/mocks/handlers";
import { createQueryClient } from "@/shared/api/query-client";

/** MSW server with the mock handlers, started for the calling test file. */
export const startMockServer = () => {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  afterEach(() => {
    cleanup();
    server.resetHandlers();
    resetMockData();
  });
  afterAll(() => server.close());
  return server;
};

/** Renders the whole app at a path, signed in as the mock dispatcher. */
export const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};
