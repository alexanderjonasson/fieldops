import { expect, test } from "@playwright/test";

// The critical path of a new organization, against the real API and database:
// sign up, add a customer, create a work order, open it.
test("a new owner signs up, adds a customer and creates a work order", async ({ page }) => {
  const email = `owner+${Date.now()}-${test.info().workerIndex}@example.test`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("E2E Owner");
  await page.getByLabel("Company name").fill("E2E Service AB");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Work orders" })).toBeVisible();

  await page.goto("/customers/new");
  await page.getByLabel("Name *").fill("Nordic Bakery");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("cell", { name: "Nordic Bakery" })).toBeVisible();

  await page.goto("/orders/new");
  await page.getByLabel("Customer").selectOption({ label: "Nordic Bakery" });
  await page.getByLabel("Title").fill("Oven not heating");
  await page.getByRole("button", { name: "Create work order" }).click();

  // A new organization numbers its first order WO-1001.
  const row = page.getByRole("row", { name: /WO-1001/ });
  await expect(row).toContainText("Oven not heating");
  await row.getByRole("link", { name: "Oven not heating" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "WO-1001 · Oven not heating" }),
  ).toBeVisible();
  await expect(page.getByText("Created work order")).toBeVisible();
});
