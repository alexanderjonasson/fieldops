import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderAt, startMockServer } from "@/features/work-orders/test-utils";

startMockServer();

const photo = () =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "oven.jpg", { type: "image/jpeg" });

describe("photos on a work order", () => {
  it("uploads a photo, shows it and opens it large", async () => {
    renderAt("/orders/wo-2");
    const section = within(await screen.findByRole("region", { name: /^Photos/ }));
    expect(await section.findByText("No photos yet.")).toBeTruthy();

    await userEvent.upload(screen.getByLabelText("Add photos to photos"), photo());

    await userEvent.click(await section.findByRole("button", { name: /^Photo 1 of 1/ }));
    const viewer = within(await screen.findByRole("dialog", { name: "Photo" }));
    expect(viewer.getByRole("button", { name: "Remove photo" })).toBeTruthy();
  });
});
