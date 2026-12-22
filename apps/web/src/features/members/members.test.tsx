import type { Role } from "@fieldops/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { renderAt, startMockServer } from "@/features/work-orders/test-utils";
import { me } from "@/mocks/data";

const server = startMockServer();

const signedInAs = (role: Role, email = me.user.email) =>
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json({ ...me, role, user: { ...me.user, email } })),
  );

const signedOut = () =>
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json(
        { type: "about:blank", title: "Sign in to continue", status: 401, code: "UNAUTHENTICATED" },
        { status: 401, headers: { "Content-Type": "application/problem+json" } },
      ),
    ),
  );

const stubClipboard = () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
};

// jsdom ignores media queries, so the table and the mobile cards are both rendered: read the table.
const memberRows = async () => {
  const table = await screen.findByRole("table", { name: "Members" });
  return within(table).getAllByRole<HTMLTableRowElement>("row").slice(1);
};

/** One pending invitation row, found by its email. */
const invitationRow = async (email: string) =>
  within((await screen.findByText(email)).closest("li")!);

const invitationList = async () => {
  const section = (await screen.findByRole("heading", { name: "Pending invitations" })).closest(
    "section",
  )!;
  return within(section);
};

describe("members page", () => {
  it("lists members with their role and customer, and the pending invitations", async () => {
    signedInAs("owner");
    renderAt("/members");

    const jonas = (await memberRows()).find((row) => row.textContent?.includes("Jonas B."));
    expect(jonas?.cells[1]?.textContent).toBe("Customer");
    expect(jonas?.cells[2]?.textContent).toBe("Nordic Bakery");

    const invitations = await invitationList();
    expect(await invitations.findByText("ali.new@example.test")).toBeDefined();
    expect(invitations.getByText(/^Customer for Lund Café · expires /)).toBeDefined();
    expect(invitations.getByText(/^Dispatcher · expired /)).toBeDefined();
    // Used invitations are not pending.
    expect(invitations.queryByText("sara@example.test")).toBeNull();
  });

  it("copies an invitation link", async () => {
    const writeText = stubClipboard();
    signedInAs("admin");
    renderAt("/members");

    const row = await invitationRow("ali.new@example.test");
    await userEvent.click(row.getByRole("button", { name: "Copy link for ali.new@example.test" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/invite/inv-ali`);
    expect(await row.findByText("Link for ali.new@example.test copied")).toBeDefined();
  });

  it("revokes an invitation after asking", async () => {
    signedInAs("owner");
    renderAt("/members");

    const row = await invitationRow("ali.new@example.test");
    await userEvent.click(
      row.getByRole("button", { name: "Revoke invitation for ali.new@example.test" }),
    );
    const confirm = await screen.findByRole("alertdialog", {
      name: "Revoke the invitation for ali.new@example.test?",
    });
    await userEvent.click(within(confirm).getByRole("button", { name: "Revoke" }));

    await waitFor(() => expect(screen.queryByText("ali.new@example.test")).toBeNull());
  });

  it("is not available to dispatchers", async () => {
    renderAt("/members");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeDefined();
  });
});

describe("invite panel", () => {
  it("needs a customer for customer users, then shows the link to copy", async () => {
    const writeText = stubClipboard();
    signedInAs("owner");
    const router = renderAt("/members/invite");

    const panel = await screen.findByRole("dialog", { name: "Invite member" });
    await userEvent.type(within(panel).getByLabelText("Email"), "Lisa.Two@Cafe.example");
    await userEvent.selectOptions(within(panel).getByLabelText("Role"), "Customer");
    await userEvent.click(within(panel).getByRole("button", { name: "Create link" }));
    expect(
      await within(panel).findByText("Choose the customer this user belongs to"),
    ).toBeDefined();

    await within(panel).findByRole("option", { name: "Lund Café" });
    await userEvent.selectOptions(within(panel).getByLabelText("Customer"), "Lund Café");
    await userEvent.click(within(panel).getByRole("button", { name: "Create link" }));

    const link = await within(panel).findByLabelText<HTMLInputElement>("Invitation link");
    expect(link.value).toMatch(new RegExp(`^${window.location.origin}/invite/`));
    expect(within(panel).getByText(/lisa\.two@cafe\.example/)).toBeDefined();
    const copy = within(panel).getByRole("button", { name: "Copy link" });
    await waitFor(() => expect(document.activeElement).toBe(copy));
    await userEvent.click(copy);
    expect(writeText).toHaveBeenCalledWith(link.value);

    await userEvent.click(within(panel).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/members"));
    expect(await (await invitationList()).findByText("lisa.two@cafe.example")).toBeDefined();
  });

  it("shows the API's field error for someone who is already a member", async () => {
    signedInAs("owner");
    renderAt("/members/invite");

    const panel = await screen.findByRole("dialog", { name: "Invite member" });
    await userEvent.type(within(panel).getByLabelText("Email"), "sara@example.test");
    await userEvent.click(within(panel).getByRole("button", { name: "Create link" }));

    expect(await within(panel).findByText("Already a member of this organization")).toBeDefined();
    expect(within(panel).getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  });

  it("offers Owner only to owners", async () => {
    signedInAs("admin");
    renderAt("/members/invite");

    const role = await within(
      await screen.findByRole("dialog", { name: "Invite member" }),
    ).findByLabelText("Role");
    const options = within(role)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["Admin", "Dispatcher", "Technician", "Customer"]);
  });
});

describe("accept page", () => {
  it("lets someone new sign up and join, then opens their start page", async () => {
    signedOut();
    let body: unknown;
    server.events.on("request:start", async ({ request }) => {
      if (request.url.endsWith("/sign-up")) body = await request.clone().json();
    });
    const router = renderAt("/invite/inv-ali");

    expect(await screen.findByRole("heading", { name: "Join Nordic Service AB" })).toBeDefined();
    expect(screen.getByText("as Technician")).toBeDefined();
    expect((await screen.findByLabelText<HTMLInputElement>("Email")).value).toBe(
      "ali.new@example.test",
    );

    await userEvent.click(screen.getByRole("button", { name: "Create account and join" }));
    expect(await screen.findByText("Name is required")).toBeDefined();
    expect(screen.getByText("At least 8 characters", { selector: "[id$=error]" })).toBeDefined();

    await userEvent.type(screen.getByLabelText("Your name"), "Ali K.");
    await userEvent.type(screen.getByLabelText("Password"), "a-good-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account and join" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/my-orders"));
    expect(body).toEqual({ name: "Ali K.", password: "a-good-password" });
    server.events.removeAllListeners();
  });

  it("offers sign-in for an email that already has an account", async () => {
    signedOut();
    server.use(
      http.post("*/api/v1/invites/:id/sign-up", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Validation failed",
            status: 400,
            code: "VALIDATION_FAILED",
            errors: [{ path: "email", message: "This email already has an account." }],
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/invite/inv-ali");

    await userEvent.type(await screen.findByLabelText("Your name"), "Ali K.");
    await userEvent.type(screen.getByLabelText("Password"), "a-good-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account and join" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("ali.new@example.test already has an account.");
    expect(
      within(alert).getByRole("link", { name: "Sign in to accept" }).getAttribute("href"),
    ).toBe(`/sign-in?redirect=${encodeURIComponent("/invite/inv-ali")}`);
  });

  it("says when there have been too many sign-ups from the network", async () => {
    signedOut();
    server.use(
      http.post("*/api/v1/invites/:id/sign-up", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Too many requests", status: 429, code: "RATE_LIMITED" },
          { status: 429, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderAt("/invite/inv-ali");

    await userEvent.type(await screen.findByLabelText("Your name"), "Ali K.");
    await userEvent.type(screen.getByLabelText("Password"), "a-good-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account and join" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many sign-ups from this network. Please try again in an hour.",
    );
  });

  it("tells a signed-in user with the invited email that an account has one organization", async () => {
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json({
          ...me,
          role: "owner",
          user: { ...me.user, email: "ali.new@example.test" },
          organization: { ...me.organization, name: "Ali's Own AB" },
        }),
      ),
    );
    const router = renderAt("/invite/inv-ali");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "You already belong to Ali's Own AB. A FieldOps account can belong to one organization, so you cannot join Nordic Service AB with it. Ask them to invite another email address.",
    );
    expect(screen.queryByRole("button", { name: /^Join/ })).toBeNull();

    await userEvent.click(screen.getByRole("link", { name: "Go to Ali's Own AB" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/orders"));
  });

  it("fills in the invited email when the user goes to sign in", async () => {
    signedOut();
    renderAt("/invite/inv-ali");

    await userEvent.click(await screen.findByRole("link", { name: "Sign in to accept" }));

    expect((await screen.findByLabelText<HTMLInputElement>("Email")).value).toBe(
      "ali.new@example.test",
    );
  });

  it("lets someone with an account but no organization sign in and join", async () => {
    signedOut();
    let accepted = 0;
    server.use(
      http.post("*/api/auth/sign-in/email", () => HttpResponse.json({ redirect: false })),
      http.post("*/api/v1/invites/:id/accept", () => {
        accepted += 1;
        return HttpResponse.json({ ...me, role: "technician" });
      }),
    );
    const router = renderAt("/invite/inv-ali");

    await userEvent.click(await screen.findByRole("link", { name: "Sign in to accept" }));
    await userEvent.type(await screen.findByLabelText("Password"), "a-good-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const join = await screen.findByRole("button", { name: "Join Nordic Service AB" });
    expect(accepted).toBe(0);
    await userEvent.click(join);

    await waitFor(() => expect(router.state.location.pathname).toBe("/my-orders"));
    expect(accepted).toBe(1);
  });

  it("explains when an account does not belong to an organization", async () => {
    signedOut();
    server.use(http.post("*/api/auth/sign-in/email", () => HttpResponse.json({ redirect: false })));
    renderAt("/sign-in");

    await userEvent.type(await screen.findByLabelText("Email"), "ali.new@example.test");
    await userEvent.type(screen.getByLabelText("Password"), "a-good-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "This account does not belong to a company. Ask for an invitation and open its link.",
    );
  });

  it("tells a user signed in with another email to sign out first", async () => {
    renderAt("/invite/inv-ali");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "This invitation is for ali.new@example.test, but you are signed in as maria@example.test.",
    );
    expect(screen.getByRole("button", { name: "Sign out and continue" })).toBeDefined();
  });

  it("shows the sign-up form once the other user has signed out (FO-072)", async () => {
    server.use(
      http.post("*/api/auth/sign-out", () => {
        signedOut();
        return HttpResponse.json({ success: true });
      }),
    );
    renderAt("/invite/inv-ali");

    await userEvent.click(await screen.findByRole("button", { name: "Sign out and continue" }));

    expect(await screen.findByLabelText("Your name")).toBeDefined();
    expect(screen.queryByText(/but you are signed in as/)).toBeNull();
  });

  it("says when an invitation expired, was used or does not exist", async () => {
    renderAt("/invite/inv-expired");
    expect(
      await screen.findByRole("heading", { name: "This invitation has expired" }),
    ).toBeDefined();
    expect(screen.getByText("Ask Nordic Service AB for a new invitation.")).toBeDefined();
  });

  it("says when an invitation was already used", async () => {
    renderAt("/invite/inv-used");
    expect(
      await screen.findByRole("heading", { name: "This invitation has already been used" }),
    ).toBeDefined();
  });

  it("says when the link is wrong", async () => {
    renderAt("/invite/no-such-invitation");
    expect(await screen.findByRole("heading", { name: "Invitation not found" })).toBeDefined();
  });
});

describe("changing and removing members", () => {
  const table = async () => within(await screen.findByRole("table", { name: "Members" }));
  const rowOf = async (name: string) =>
    // The name, not the hidden "Remove <name>" text in the button.
    within((await (await table()).findByText(name, { selector: "p" })).closest("tr")!);

  it("changes a member's role", async () => {
    signedInAs("owner");
    renderAt("/members");

    const row = await rowOf("Ali K.");
    await userEvent.selectOptions(row.getByLabelText("Role for Ali K."), "dispatcher");

    await waitFor(() =>
      expect(row.getByLabelText<HTMLSelectElement>("Role for Ali K.").value).toBe("dispatcher"),
    );
    expect(row.getByLabelText<HTMLSelectElement>("Role for Ali K.").disabled).toBe(false);
  });

  it("explains that the last owner must stay an owner", async () => {
    signedInAs("owner");
    renderAt("/members");

    const row = await rowOf("Eva N.");
    await userEvent.selectOptions(row.getByLabelText("Role for Eva N."), "admin");

    expect((await row.findByRole("alert")).textContent).toBe(
      "An organization needs at least one owner. Make someone else an owner first.",
    );
    await waitFor(() =>
      expect(row.getByLabelText<HTMLSelectElement>("Role for Eva N.").value).toBe("owner"),
    );
  });

  it("removes a member after asking", async () => {
    signedInAs("owner");
    renderAt("/members");

    const row = await rowOf("Sara L.");
    await userEvent.click(row.getByRole("button", { name: "Remove Sara L." }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Remove Sara L.?" }));
    await userEvent.click(dialog.getByRole("button", { name: "Remove" }));

    await waitFor(async () =>
      expect((await table()).queryByText("Sara L.", { selector: "p" })).toBeNull(),
    );
  });

  it("does not let the last owner be removed", async () => {
    signedInAs("owner");
    renderAt("/members");

    const row = await rowOf("Eva N.");
    await userEvent.click(row.getByRole("button", { name: "Remove Eva N." }));
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );

    expect((await row.findByRole("alert")).textContent).toMatch(/at least one owner/);
    expect((await table()).getByText("Eva N.", { selector: "p" })).toBeDefined();
  });

  it("lets an admin manage staff, but not owners or the owner role", async () => {
    signedInAs("admin");
    renderAt("/members");

    const eva = await rowOf("Eva N.");
    expect(eva.queryByRole("combobox")).toBeNull();
    expect(eva.queryByRole("button", { name: /Remove/ })).toBeNull();

    const ali = await rowOf("Ali K.");
    const options = within(ali.getByLabelText("Role for Ali K.")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Admin",
      "Dispatcher",
      "Technician",
    ]);
  });

  it("shows your own row and customer users without a role select", async () => {
    signedInAs("owner");
    renderAt("/members");

    const own = await rowOf(me.user.name);
    expect(own.queryByRole("combobox")).toBeNull();
    expect(own.queryByRole("button", { name: /Remove/ })).toBeNull();
    expect(own.getByText(/\(you\)$/)).toBeDefined();

    const jonas = await rowOf("Jonas B.");
    expect(jonas.queryByRole("combobox")).toBeNull();
    expect(jonas.getByRole("button", { name: "Remove Jonas B." })).toBeDefined();
  });
});
