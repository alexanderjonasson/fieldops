const openDialog = '[role="dialog"], [role="alertdialog"]';

/**
 * After a panel route closes, focuses the first visible element that matches `selector`, for
 * example the link that opened the panel (the table and the mobile cards can both have it).
 *
 * navigate() changes the URL at once, but React can keep the panel mounted for a frame or two.
 * Focus moved out while it is still there is pulled back in by its focus trap, and then lost
 * when the panel goes (FO-068). So this tries again each frame until focus stays on the
 * element and no dialog is open, for at most `frames` frames.
 */
export const focusAfterClose = (selector: string, frames = 30) => {
  const attempt = (left: number) =>
    requestAnimationFrame(() => {
      const target = [...document.querySelectorAll<HTMLElement>(selector)].find(
        (element) => element.getClientRects().length > 0,
      );
      if (target && document.activeElement !== target) target.focus();
      const settled =
        target !== undefined &&
        document.activeElement === target &&
        document.querySelector(openDialog) === null;
      if (!settled && left > 1) attempt(left - 1);
    });
  attempt(frames);
};
