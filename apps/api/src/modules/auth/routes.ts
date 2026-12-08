import { randomBytes } from "node:crypto";
import { Router } from "express";
import { APIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { signUpInputSchema } from "@fieldops/shared";
import { auth } from "../../auth";
import { validationFailed } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { createRateLimit } from "../../middleware/rate-limit";
import { requireTrustedOrigin } from "../../middleware/require-trusted-origin";
import { buildMe } from "./me";

export const authRouter = Router();

const toSlug = (name: string) =>
  `${name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)}-${randomBytes(3).toString("hex")}`;

// Each sign-up creates a user and an organization: 10 per hour per address (docs/security.md, #3).
const signUpLimit = createRateLimit({ windowMs: 60 * 60 * 1000, limit: 10 });

authRouter.post("/sign-up", requireTrustedOrigin, signUpLimit, async (req, res) => {
  const { name, email, password, organizationName } = validate(signUpInputSchema, req.body);
  const headers = fromNodeHeaders(req.headers);

  try {
    const { user } = await auth.api.signUpEmail({ body: { name, email, password }, headers });
    // shortcut: not one transaction; if this fails the user exists without an organization
    await auth.api.createOrganization({
      body: { name: organizationName, slug: toSlug(organizationName), userId: user.id },
    });
    // Sign in after the organization exists, so the session hook sets it as active.
    const signIn = await auth.api.signInEmail({
      body: { email, password },
      headers,
      returnHeaders: true,
    });
    for (const cookie of signIn.headers.getSetCookie()) res.append("Set-Cookie", cookie);
    res.status(201).json({ userId: user.id });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      throw validationFailed([{ path: "email", message: "Email is already in use" }]);
    }
    throw error;
  }
});

authRouter.get("/me", authenticate, async (req, res) => {
  res.json(await buildMe(getActor(req)));
});
