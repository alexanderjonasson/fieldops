import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { me } from "@/mocks/data";
import { renderAt, startMockServer } from "./test-utils";

startMockServer();

/** Signs the mock session in as a technician; resetMockData restores the dispatcher. */
const signInAsTechnician = (id: string, name: string) =>
  Object.assign(me, {
    user: { id, name, email: `${id}@example.test` },
    role: "technician",
  });

const cards = async () =>
  within(await screen.findByRole("list", { name: "Orders" })).getAllByRole("article");

describe("my orders", () => {
  it("shows the technician's active orders, in progress first", async () => {
    signInAsTechnician("u-ali", "Ali K.");
    renderAt("/my-orders");

    const [first, second, ...rest] = await cards();
    expect(rest).toHaveLength(0);
    expect(within(first!).getByRole("link").textContent).toBe("Display error E12");
    expect(within(second!).getByRole("link").textContent).toBe("Replace gasket");
    expect(screen.getByRole("link", { name: "Active (2)" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("shows where and when on the card (FO-075)", async () => {
    signInAsTechnician("u-sara", "Sara L.");
    renderAt("/my-orders");

    const [card] = await cards();
    expect(within(card!).getByText("Kyrkgatan 5, Lund")).toBeDefined();
    const time = card!.querySelector("time");
    expect(time?.getAttribute("datetime")).toBe("2026-12-09T08:00:00.000Z");
    expect(time?.parentElement?.textContent).toMatch(/^Scheduled Dec 9, 2026/);
  });

  it("starts work on an assigned order from the list", async () => {
    signInAsTechnician("u-sara", "Sara L.");
    renderAt("/my-orders");

    const [card] = await cards();
    await userEvent.click(within(card!).getByRole("button", { name: "Start work" }));

    expect(await within(card!).findByText("In progress")).toBeDefined();
    expect(within(card!).queryByRole("button", { name: "Start work" })).toBeNull();
  });

  it("says when there is nothing to do", async () => {
    signInAsTechnician("u-new", "New Technician");
    renderAt("/my-orders");

    expect(await screen.findByText("No active orders. Nice work.")).toBeDefined();
    await userEvent.click(screen.getByRole("link", { name: "Completed" }));
    expect(await screen.findByText("No completed orders yet.")).toBeDefined();
  });
});
