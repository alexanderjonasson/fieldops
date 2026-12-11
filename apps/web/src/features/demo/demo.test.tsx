import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/routes";
import { demoMe } from "@/mocks/data";
import { handlers } from "@/mocks/handlers";
import { createQueryClient } from "@/shared/api/query-client";

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

const signedOut = () =>
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json(
        { type: "about:blank", title: "Unauthorized", status: 401, code: "UNAUTHENTICATED" },
        { status: 401, headers: { "Content-Type": "application/problem+json" } },
      ),
    ),
  );

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

describe("landing page", () => {
  beforeEach(signedOut);

  it("shows the landing page at / to visitors, and sign-in elsewhere", async () => {
    renderAt("/");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Service orders from dispatch to done",
      }),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");

    cleanup();
    const router = renderAt("/orders");
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(router.state.location.pathname).toBe("/sign-in");
  });

  it("starts a demo as the chosen role and opens that role's start page", async () => {
    const calls: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") calls.push(new URL(request.url).pathname);
    });
    const router = renderAt("/");

    await userEvent.click(await screen.findByRole("button", { name: "Open as technician" }));

    expect(await screen.findByRole("heading", { level: 1, name: "My orders" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/my-orders");
    expect(calls).toEqual(["/api/v1/demo", "/api/v1/demo/switch"]);
    expect(screen.getByRole("button", { name: /Demo: viewing as Technician/ })).toBeDefined();
    server.events.removeAllListeners();
  });

  it("opens the demo from the sign-in page, for visitors who signed out", async () => {
    const router = renderAt("/sign-in");

    await userEvent.click(await screen.findByRole("button", { name: "Customer" }));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/portal"));
    expect(screen.getByRole("button", { name: /Demo: viewing as Customer/ })).toBeDefined();
  });

  it("says when too many demos were started", async () => {
    server.use(
      http.post("*/api/v1/demo", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Too Many Requests", status: 429, code: "RATE_LIMITED" },
          { status: 429 },
        ),
      ),
    );
    renderAt("/");

    await userEvent.click(await screen.findByRole("button", { name: "Open as dispatcher" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many demos started from this network. Please try again in a few minutes.",
    );
    expect(screen.getByRole("button", { name: "Open as dispatcher" })).toHaveProperty(
      "disabled",
      false,
    );
  });
});

describe("demo bar", () => {
  it("is hidden outside a demo organization", async () => {
    renderAt("/orders");
    await screen.findByRole("heading", { level: 1, name: "Work orders" });
    expect(screen.queryByRole("button", { name: /Demo: viewing as/ })).toBeNull();
  });

  it("sends a demo visitor on another role's page to their own start page (FO-077)", async () => {
    server.use(http.get("*/api/v1/me", () => HttpResponse.json(demoMe("customer"))));
    const router = renderAt("/orders/wo-1");

    await screen.findByRole("button", { name: "Demo: viewing as Customer" });
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/portal"));
    expect(screen.queryByRole("heading", { name: "Page not found" })).toBeNull();
  });

  it("still says Page not found outside a demo organization (ADR-008)", async () => {
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json({
          ...demoMe("customer"),
          organization: { ...demoMe("customer").organization, isDemo: false },
        }),
      ),
    );
    const router = renderAt("/orders/wo-1");

    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeDefined();
    expect(router.state.location.pathname).toBe("/orders/wo-1");
  });

  it("offers the three demo roles with the current one checked", async () => {
    server.use(http.get("*/api/v1/me", () => HttpResponse.json(demoMe("dispatcher"))));
    renderAt("/orders");

    await userEvent.click(
      await screen.findByRole("button", { name: "Demo: viewing as Dispatcher" }),
    );

    const menu = within(await screen.findByRole("menu"));
    const items = menu.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual(["Dispatcher", "Technician", "Customer"]);
    expect(
      menu.getByRole("menuitemradio", { name: "Dispatcher" }).getAttribute("aria-checked"),
    ).toBe("true");
  });
});
