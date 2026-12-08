import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createQueryClient } from "@/shared/api/query-client";
import { ServerWakingBanner } from "./server-waking-banner";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

// Short timings: the real ones are 3 s, and 30 retries 3 s apart.
const timing = { slowAfterMs: 50, retries: 1, retryDelayMs: 100 };

const renderBanner = () =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ServerWakingBanner timing={timing} />
    </QueryClientProvider>,
  );

const health = (respond: () => Promise<Response> | Response) =>
  server.use(http.get("*/api/health", respond));

const waking = /Waking up the server/;

describe("waking-server banner", () => {
  it("stays hidden when the server answers quickly", async () => {
    health(() => HttpResponse.json({ status: "ok" }));
    renderBanner();

    await delay(150);
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shows while a slow health check runs, and hides once it answers", async () => {
    health(async () => {
      await delay(300);
      return HttpResponse.json({ status: "ok" });
    });
    renderBanner();

    expect(await screen.findByText(waking)).toBeDefined();
    await waitForEmpty();
  });

  it("says when the server does not answer, and tries again on request", async () => {
    let calls = 0;
    health(() => {
      calls += 1;
      return calls <= 2
        ? new HttpResponse(null, { status: 504 })
        : HttpResponse.json({ status: "ok" });
    });
    renderBanner();

    expect(await screen.findByText("The server is not responding.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitForEmpty();
    expect(calls).toBe(3);
  });
});

const waitForEmpty = () =>
  expect.poll(() => screen.getByRole("status").textContent, { timeout: 2000 }).toBe("");
