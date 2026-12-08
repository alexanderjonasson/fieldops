# Accessibility

Target: WCAG 2.2 AA. Last full pass: FO-054, 2026-12-08.

## Automated checks

`e2e/tests/accessibility.spec.ts` runs axe (`@axe-core/playwright`, WCAG 2.2 A and AA rules) against the real API in CI. It fails on any **serious** or **critical** violation. It covers these pages, with their forms and dialogs open:

- sign in, and sign up with field errors
- the work order list, empty and with an order
- new work order with field errors
- the customer list and the new customer panel
- the work order detail, with a checklist item and the Add time form
- the assign dialog

The test waits for animations to finish before measuring, because a panel that is still fading in reads as low contrast.

These were checked by hand in `dev:web:mock`, with axe injected (all rules, light and dark):

- the technician's My orders (both tabs) and order detail at 390 px wide
- the office pages in dark mode

They are not in the E2E test yet: a technician user needs invitations (FO-036). The critical-chain test (FO-053) will add them, together with the portal.

**Result:** no violations of any impact on any of these pages after the fixes below.

## Keyboard-only walkthrough

Done with Tab, Shift+Tab, Enter, Space and Escape, without a mouse.

| Flow                                  | What happens                                                                                                                                                                                                    | Result         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Any page                              | The first Tab shows "Skip to content". Then come the sidebar links, the user menu and the page.                                                                                                                 | ✅             |
| Work order list                       | Focus order: New work order, search, filters, sort, then each order. Each row gets a visible ring.                                                                                                              | ✅ after fix 2 |
| Order detail                          | Focus order: back link, status actions, assign/reassign, checklist checkboxes (Space ticks), remove buttons, add item, Add time. A disabled Mark completed is explained by text linked with `aria-describedby`. | ✅             |
| Assign dialog                         | Focus opens on the technician select and stays inside the dialog. Escape closes it and returns focus to Reassign.                                                                                               | ✅             |
| Add time                              | Enter opens the form with focus in Minutes. Enter in the form logs the time. Cancel or saving returns focus to Add time.                                                                                        | ✅ after fix 3 |
| Remove a checklist item or time entry | Focus moves to the section heading.                                                                                                                                                                             | ✅ after fix 3 |
| New customer panel                    | Focus opens in Name. Escape closes it and returns focus to New customer.                                                                                                                                        | ✅             |
| Forms with errors                     | Submit moves focus to the first invalid field. The error is read with it (`aria-invalid`, `aria-describedby`).                                                                                                  | ✅             |
| My orders (technician)                | The tabs are links with `aria-current`. Each card's title link covers the card. Start work is a 44 px button.                                                                                                   | ✅             |

## Fixes in FO-054

1. **My orders tabs:** the inactive tab used `text-muted-foreground` on `bg-muted`, which is below 4.5:1 (axe `color-contrast`, serious). It now uses `text-foreground/70`.
2. **Work order list rows:** keyboard focus only underlined the title. The row now gets a ring, like the cards on My orders.
3. **Time and checklist sections:** opening, closing or saving the Add time form, and removing a row, unmounted the focused element, so focus fell back to the page. Focus now goes into the form, back to Add time, or to the section heading. The Add time form also moves focus to the first invalid field, like the other forms.

## Not covered yet

- **Screen reader pass** (NVDA or VoiceOver): planned for the bug bash (FO-064).
- **Portal pages** (FO-046) and the **machines and members pages** (FO-035, FO-036): get the same checks when they land.
