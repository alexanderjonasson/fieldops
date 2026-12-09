import { expect, test, type Page } from "@playwright/test";

const signUpOwner = async (page: Page) => {
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("E2E Owner");
  await page.getByLabel("Company name").fill("E2E Chain AB");
  await page
    .getByLabel("Email")
    .fill(`owner+${Date.now()}-${test.info().workerIndex}@example.test`);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Work orders" })).toBeVisible();
};

// The critical chain (FO-053), against the real API and database: the office creates and
// assigns an order, the technician completes it on a phone, and the office sees it done.
// The owner dispatches: owners can do everything a dispatcher can.
// shortcut: stops at the office; the customer portal step is added with FO-046
test("an order goes from dispatch to a technician and back as completed", async ({
  page,
  browser,
}) => {
  await signUpOwner(page);

  await page.goto("/customers/new");
  await page.getByLabel("Name *").fill("Nordic Bakery");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("cell", { name: "Nordic Bakery" })).toBeVisible();

  // Invite a technician and pass the link on, as a dispatcher would by chat.
  await page.goto("/members/invite");
  const technicianEmail = `tech+${Date.now()}-${test.info().workerIndex}@example.test`;
  await page.getByLabel("Email").fill(technicianEmail);
  await page.getByLabel("Role").selectOption({ label: "Technician" });
  await page.getByRole("button", { name: "Create link" }).click();
  const invitationLink = await page.getByLabel("Invitation link").inputValue();

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const technician = await phone.newPage();
  await technician.goto(invitationLink);
  await technician.getByLabel("Your name").fill("Ali Tech");
  await technician.getByLabel("Password").fill("correct-horse-battery");
  await technician.getByRole("button", { name: "Create account and join" }).click();
  await expect(technician.getByRole("heading", { level: 1, name: "My orders" })).toBeVisible();

  // Create an order with a checklist and assign it.
  await page.goto("/orders/new");
  await page.getByLabel("Customer").selectOption({ label: "Nordic Bakery" });
  await page.getByLabel("Title").fill("Oven not heating");
  await page.getByRole("button", { name: "Create work order" }).click();
  await page.getByRole("link", { name: "Oven not heating" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oven not heating");
  for (const step of ["Check thermostat", "Test run 10 min"]) {
    await page.getByLabel("New checklist item").fill(step);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("checkbox", { name: step })).toBeVisible();
  }
  await page.getByRole("button", { name: "Assign" }).click();
  await page.getByLabel("Technician").selectOption({ label: "Ali Tech" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Assigned to Ali Tech")).toBeVisible();

  // The technician finds it on the phone and does the work.
  await technician.reload();
  await technician.getByRole("link", { name: /Oven not heating/ }).click();
  await technician.getByRole("button", { name: "Start work" }).click();
  await expect(technician.getByText("In progress", { exact: true })).toBeVisible();
  for (const step of ["Check thermostat", "Test run 10 min"]) {
    // click, not check(): the box only turns checked once the server has answered.
    await technician.getByRole("checkbox", { name: step }).click();
    await expect(technician.getByRole("checkbox", { name: step })).toBeChecked();
  }
  await technician.getByRole("button", { name: "Add time" }).click();
  await technician.getByLabel("Minutes").fill("90");
  await technician.getByRole("button", { name: "Log time" }).click();
  await expect(technician.getByRole("heading", { name: /Time\s+1 h 30 min/ })).toBeVisible();
  await technician.getByRole("button", { name: "Mark completed" }).click();
  await expect(technician.getByText("Completed", { exact: true })).toBeVisible();
  await phone.close();

  // The office sees the order completed.
  await page.goto("/orders");
  await expect(page.getByRole("row", { name: /Oven not heating/ })).toContainText("Completed");
});
