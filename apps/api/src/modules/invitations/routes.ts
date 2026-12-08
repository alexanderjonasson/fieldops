import { Router } from "express";
import { APIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import {
  createInvitationInputSchema,
  idSchema,
  invitationListQuerySchema,
  invitationSignUpInputSchema,
} from "@fieldops/shared";
import { auth } from "../../auth";
import { validationFailed } from "../../lib/errors";
import { validate } from "../../lib/validate";
import {
  authenticate,
  authenticateUser,
  getActor,
  getSessionUser,
  resolveActor,
} from "../../middleware/authenticate";
import { createRateLimit } from "../../middleware/rate-limit";
import { requireTrustedOrigin } from "../../middleware/require-trusted-origin";
import { buildMe } from "../auth/me";
import { invitationService } from "./service";

export const invitationsRouter = Router();

/** The MeResponse for a user who just joined, so the web app can go straight in. */
const meAfterJoining = async (userId: string, organizationId: string) => {
  const actor = await resolveActor(userId, organizationId);
  if (!actor) throw new Error("Accepted invitation without a membership");
  return buildMe(actor);
};

// Owners and admins manage invitations (members page).
invitationsRouter.use("/invitations", authenticate);

invitationsRouter.get("/invitations", async (req, res) => {
  const query = validate(invitationListQuerySchema, req.query);
  res.json(await invitationService.list(getActor(req), query));
});

invitationsRouter.post("/invitations", async (req, res) => {
  const input = validate(createInvitationInputSchema, req.body);
  res.status(201).json(await invitationService.create(getActor(req), input));
});

invitationsRouter.delete("/invitations/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  await invitationService.revoke(getActor(req), id);
  res.status(204).end();
});

// The accept page (/invite/:id). The link is the secret, so the preview needs no session.

invitationsRouter.get("/invites/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await invitationService.preview(id));
});

invitationsRouter.post(
  "/invites/:id/accept",
  requireTrustedOrigin,
  authenticateUser,
  async (req, res) => {
    const id = validate(idSchema, req.params.id);
    const user = getSessionUser(req);
    const organizationId = await invitationService.accept(user, id);
    res.json(await meAfterJoining(user.userId, organizationId));
  },
);

// Calls auth.api.* on the server, which Better Auth's limiter does not cover: 10 per hour per
// address, like /sign-up (docs/security.md, #3).
const signUpLimit = createRateLimit({ windowMs: 60 * 60 * 1000, limit: 10 });

invitationsRouter.post(
  "/invites/:id/sign-up",
  requireTrustedOrigin,
  signUpLimit,
  async (req, res) => {
    const id = validate(idSchema, req.params.id);
    const { name, password } = validate(invitationSignUpInputSchema, req.body);
    // 404 or 410 before an account is created.
    const { email } = await invitationService.findUsable(id);
    const headers = fromNodeHeaders(req.headers);

    let userId: string;
    try {
      ({
        user: { id: userId },
      } = await auth.api.signUpEmail({ body: { name, email, password }, headers }));
    } catch (error) {
      if (
        error instanceof APIError &&
        error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
      ) {
        throw validationFailed([
          { path: "email", message: "This email already has an account. Sign in to accept." },
        ]);
      }
      throw error;
    }

    // shortcut: not one transaction with the sign-up; if this fails the user exists without an organization
    const organizationId = await invitationService.accept({ userId, email, sessionId: null }, id);
    // Sign in after the membership exists, so the session hook makes it the active organization.
    const signIn = await auth.api.signInEmail({
      body: { email, password },
      headers,
      returnHeaders: true,
    });
    for (const cookie of signIn.headers.getSetCookie()) res.append("Set-Cookie", cookie);
    res.status(201).json(await meAfterJoining(userId, organizationId));
  },
);
