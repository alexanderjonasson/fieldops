import { afterEach, describe, expect, it } from "vitest";
import { focusAfterClose } from "./focus-after-close";

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** jsdom has no layout: give the element a box, so it counts as visible. */
const visible = <T extends HTMLElement>(element: T) => {
  element.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList;
  return element;
};

/** A panel that is still mounted, with a trap that pulls focus back to its input. */
const openPanel = () => {
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  const input = document.createElement("input");
  dialog.append(input);
  document.body.append(dialog);
  input.focus();
  const trap = (event: FocusEvent) => {
    if (!dialog.contains(event.target as Node)) input.focus();
  };
  document.addEventListener("focusin", trap);
  return {
    input,
    close: () => {
      document.removeEventListener("focusin", trap);
      dialog.remove();
    },
  };
};

afterEach(() => document.body.replaceChildren());

describe("focusAfterClose (FO-068)", () => {
  it("keeps trying until the panel is gone, then focus stays on the opener", async () => {
    const opener = visible(document.createElement("a"));
    opener.href = "/machines/new";
    document.body.append(opener);
    const panel = openPanel();

    focusAfterClose('a[href="/machines/new"]');
    await nextFrame();
    // The trap won this frame: a single attempt would end here, and focus would be lost.
    expect(document.activeElement).toBe(panel.input);

    panel.close();
    await nextFrame();
    await nextFrame();
    expect(document.activeElement).toBe(opener);
  });

  it("focuses the visible one when the table and the cards both have the link", async () => {
    const hidden = document.createElement("a");
    hidden.href = "/x";
    const shown = visible(document.createElement("a"));
    shown.href = "/x";
    document.body.append(hidden, shown);

    focusAfterClose('a[href="/x"]');
    await nextFrame();
    expect(document.activeElement).toBe(shown);
  });
});
