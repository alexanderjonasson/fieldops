import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** WCAG 2.2 A and AA rules. Moderate and minor findings are reviewed by hand, not failed on. */
const expectNoSeriousViolations = async (page: Page, name: string) => {
  // A panel or dialog still fading in reads as low contrast: measure once it has settled.
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== "running"),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      targets: nodes.map((node) => node.target.join(" ")),
    }));
  expect(serious, `axe on ${name}`).toEqual([]);
};

// FO-054: the pages an office user goes through, with their open forms and dialogs.
// Technician and portal pages are added with the critical-chain test (FO-053).
test("key pages have no serious or critical axe violations", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Service orders from dispatch to done" }),
  ).toBeVisible();
  await expectNoSeriousViolations(page, "landing");

  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expectNoSeriousViolations(page, "sign-in");

  await page.goto("/sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
  await expectNoSeriousViolations(page, "sign-up with field errors");

  await page.getByLabel("Your name").fill("A11y Owner");
  await page.getByLabel("Company name").fill("A11y Service AB");
  await page.getByLabel("Email").fill(`a11y+${Date.now()}@example.test`);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Work orders" })).toBeVisible();
  await expectNoSeriousViolations(page, "empty work order list");

  await page.goto("/customers/new");
  await expect(page.getByLabel("Name *")).toBeVisible();
  await expectNoSeriousViolations(page, "new customer panel");
  await page.getByLabel("Name *").fill("Nordic Bakery");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("cell", { name: "Nordic Bakery" })).toBeVisible();
  await expectNoSeriousViolations(page, "customer list");

  await page.goto("/orders/new");
  await page.getByRole("button", { name: "Create work order" }).click();
  await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
  await expectNoSeriousViolations(page, "new work order with field errors");
  await page.getByLabel("Customer").selectOption({ label: "Nordic Bakery" });
  await page.getByLabel("Title").fill("Oven not heating");
  await page.getByRole("button", { name: "Create work order" }).click();
  await expect(page.getByRole("row", { name: /WO-1001/ })).toBeVisible();
  await expectNoSeriousViolations(page, "work order list");

  await page.getByRole("link", { name: "Oven not heating" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WO-1001");
  await page.getByLabel("New checklist item").fill("Read error log");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Read error log" })).toBeVisible();
  await page.getByRole("button", { name: "Add time" }).click();
  await expect(page.getByLabel("Minutes")).toBeVisible();
  await expectNoSeriousViolations(page, "work order detail with forms open");

  await page
    .getByRole("button", { name: /Assign/ })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoSeriousViolations(page, "assign dialog");
});
