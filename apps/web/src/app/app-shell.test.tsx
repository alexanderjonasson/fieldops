import type { MeResponse, Role } from "@fieldops/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { me as dispatcher } from "@/mocks/data";
import { handlers } from "@/mocks/handlers";
import { createQueryClient } from "@/shared/api/query-client";
import { routes } from "./routes";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

const signInAs = (role: Role) => {
  const me: MeResponse = { ...dispatcher, role, customerId: role === "customer" ? "c-1" : null };
  server.use(http.get("*/api/v1/me", () => HttpResponse.json(me)));
};

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

// Desktop sidebar and mobile sheet both use a "Main" nav; jsdom has no media queries, so take the first.
const mainNav = () => within(screen.getAllByRole("navigation", { name: "Main" })[0]!);

describe("app shell", () => {
  it("sends a dispatcher from / to the work order list with the staff nav", async () => {
    const router = renderAt("/");

    expect(await screen.findByRole("heading", { level: 1, name: "Work orders" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/orders");
    const nav = mainNav();
    expect(nav.getByRole("link", { name: "Work orders" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(nav.getByRole("link", { name: "Customers" })).toBeDefined();
    expect(nav.queryByRole("link", { name: "Members" })).toBeNull();
  });

  it("shows Members to owners", async () => {
    signInAs("owner");
    renderAt("/members");

    expect(await screen.findByRole("heading", { level: 1, name: "Members" })).toBeDefined();
    expect(mainNav().getByRole("link", { name: "Members" })).toBeDefined();
  });

  it("gives technicians My orders and hides pages they may not use", async () => {
    signInAs("technician");
    const router = renderAt("/");

    expect(await screen.findByRole("heading", { level: 1, name: "My orders" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/my-orders");
    expect(mainNav().queryByRole("link", { name: "Work orders" })).toBeNull();

    await router.navigate("/members");
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeDefined();
  });

  it("puts customers in the portal layout", async () => {
    signInAs("customer");
    const router = renderAt("/");

    expect(await screen.findByRole("heading", { level: 1, name: "My machines" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/portal");
    expect(mainNav().getByRole("link", { name: "My orders" })).toBeDefined();

    await router.navigate("/customers");
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeDefined();
  });

  it("starts with a skip link to the main content", async () => {
    renderAt("/orders");
    await screen.findByRole("heading", { level: 1, name: "Work orders" });

    await userEvent.tab();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute("href")).toBe("#main");
  });

  it("sends a signed-out user to sign-in, remembering the page", async () => {
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Unauthorized", status: 401, code: "UNAUTHENTICATED" },
          { status: 401, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    const router = renderAt("/orders");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/sign-in");
    expect(router.state.location.search).toBe("?redirect=%2Forders");
  });

  it("offers a retry when the session cannot be loaded", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/me", () => {
        calls += 1;
        return calls <= 3 ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(dispatcher);
      }),
    );
    renderAt("/orders");

    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    await userEvent.click(retry);
    expect(await screen.findByRole("heading", { level: 1, name: "Work orders" })).toBeDefined();
  });
});
