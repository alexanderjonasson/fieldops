import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { routes } from "@/app/routes";
import { me as dispatcher } from "@/mocks/data";
import { handlers } from "@/mocks/handlers";
import { createQueryClient } from "@/shared/api/query-client";

const problem = (status: number, code: string, errors?: { path: string; message: string }[]) =>
  HttpResponse.json(
    { type: "about:blank", title: "Error", status, code, errors },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

// A tiny fake of the API's session: /me answers 401 until sign-in or sign-up succeeds.
let signedIn = false;
const sessionHandlers = [
  http.get("*/api/v1/me", () =>
    signedIn ? HttpResponse.json(dispatcher) : problem(401, "UNAUTHENTICATED"),
  ),
  http.post("*/api/auth/sign-in/email", async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    if (body.password !== "correct-horse") {
      return HttpResponse.json({ code: "INVALID_EMAIL_OR_PASSWORD" }, { status: 401 });
    }
    signedIn = true;
    return HttpResponse.json({ redirect: false });
  }),
  http.post("*/api/v1/sign-up", async ({ request }) => {
    const body = (await request.json()) as { email: string };
    if (body.email === "taken@example.test") {
      return problem(400, "VALIDATION_FAILED", [
        { path: "email", message: "Email is already in use" },
      ]);
    }
    signedIn = true;
    return HttpResponse.json({ userId: "u-new" }, { status: 201 });
  }),
];

const server = setupServer(...sessionHandlers, ...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
beforeEach(() => {
  signedIn = false;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("protected routes", () => {
  it("send a signed-out user to sign-in and back to the page after signing in", async () => {
    const router = renderAt("/customers?q=acme");

    await heading("Sign in");
    expect(router.state.location.pathname).toBe("/sign-in");

    await userEvent.type(screen.getByLabelText("Email"), "dispatcher@example.test");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await heading("Customers");
    expect(router.state.location.pathname + router.state.location.search).toBe("/customers?q=acme");
  });

  it("send a signed-in user from sign-in to their start page", async () => {
    signedIn = true;
    const router = renderAt("/sign-in");

    await heading("Work orders");
    expect(router.state.location.pathname).toBe("/orders");
  });
});

describe("the start page while the server wakes up", () => {
  const landing = "Service orders from dispatch to done";

  it("shows at once, and a demo started meanwhile survives the late /me answer", async () => {
    let answerMe = () => {};
    const waiting = new Promise<void>((resolve) => (answerMe = resolve));
    server.use(
      http.get("*/api/v1/me", async () => {
        await waiting;
        return problem(401, "UNAUTHENTICATED");
      }),
    );
    const router = renderAt("/");

    expect(await heading(landing)).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Open as dispatcher" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/orders"));

    answerMe();
    await delay(50);
    expect(await heading("Work orders")).toBeDefined();
    expect(router.state.location.pathname).toBe("/orders");
  });

  it("does not flash by for someone who was signed in on this browser", async () => {
    signedIn = true;
    renderAt("/orders");
    expect(await heading("Work orders")).toBeDefined();
    cleanup();

    server.use(http.get("*/api/v1/me", () => delay("infinite")));
    renderAt("/");
    expect(screen.getByText("Loading…")).toBeDefined();
    expect(screen.queryByRole("heading", { name: landing })).toBeNull();
  });
});

describe("sign-in", () => {
  it("shows field errors and focuses the first one", async () => {
    renderAt("/sign-in");
    await heading("Sign in");

    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const email = screen.getByLabelText("Email");
    expect(screen.getByText("Enter a valid email address")).toBeDefined();
    expect(screen.getByText("Password is required")).toBeDefined();
    expect(email.getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it("shows one generic error for wrong credentials", async () => {
    renderAt("/sign-in");
    await heading("Sign in");

    await userEvent.type(screen.getByLabelText("Email"), "someone@example.test");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Email or password is incorrect.");
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBeNull();
  });
});

describe("sign-up", () => {
  const fill = async (email: string, password = "long-enough-password") => {
    await userEvent.type(screen.getByLabelText("Your name"), "Ada Lovelace");
    await userEvent.type(screen.getByLabelText("Company name"), "Analytical AB");
    await userEvent.type(screen.getByLabelText("Email"), email);
    await userEvent.type(screen.getByLabelText("Password"), password);
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
  };

  it("checks the contract's rules before calling the API", async () => {
    renderAt("/sign-up");
    await heading("Create an account");

    await fill("ada@example.test", "short");

    expect(screen.getByText("At least 8 characters")).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Password")));
  });

  it("shows field errors from the API next to the field", async () => {
    renderAt("/sign-up");
    await heading("Create an account");

    await fill("taken@example.test");

    expect(await screen.findByText("Email is already in use")).toBeDefined();
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  });

  it("says when there were too many sign-ups", async () => {
    server.use(http.post("*/api/v1/sign-up", () => problem(429, "RATE_LIMITED")));
    renderAt("/sign-up");
    await heading("Create an account");

    await fill("ada@example.test");

    expect(
      await screen.findByText("Too many sign-ups from this network. Please try again in an hour."),
    ).toBeDefined();
  });

  it("signs the new owner in and opens the app", async () => {
    const router = renderAt("/sign-up");
    await heading("Create an account");

    await fill("ada@example.test");

    await heading("Work orders");
    expect(router.state.location.pathname).toBe("/orders");
  });
});
