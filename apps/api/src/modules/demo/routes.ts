import type { Response } from "express";
import { Router } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { demoSwitchInputSchema } from "@fieldops/shared";
import { auth } from "../../auth";
import { validate } from "../../lib/validate";
import { authenticate, getActor, resolveActor } from "../../middleware/authenticate";
import { createRateLimit } from "../../middleware/rate-limit";
import { requireTrustedOrigin } from "../../middleware/require-trusted-origin";
import { buildMe } from "../auth/me";
import {
  createDemoOrganization,
  deleteExpiredDemos,
  demoCredentials,
  demoUserFor,
} from "./service";

export const demoRouter = Router();

// Each demo writes a whole organization: 5 per 10 minutes per address (docs/security.md).
const demoLimit = createRateLimit({ windowMs: 10 * 60 * 1000, limit: 5 });

/** Signs in as a demo user, sets the session cookie and answers MeResponse. */
const signInAs = async (
  res: Response,
  headers: Headers,
  user: { id: string; email: string },
  organizationId: string,
) => {
  const signIn = await auth.api.signInEmail({
    body: demoCredentials(user),
    headers,
    returnHeaders: true,
  });
  for (const cookie of signIn.headers.getSetCookie()) res.append("Set-Cookie", cookie);
  const actor = await resolveActor(user.id, organizationId);
  if (!actor) throw new Error("Demo user without a membership");
  res.json(await buildMe(actor));
};

/** A new demo organization, signed in as its dispatcher (FO-050). */
demoRouter.post("/demo", requireTrustedOrigin, demoLimit, async (req, res) => {
  // Lazy cleanup: no scheduler on the free hosting plan (ADR-007).
  await deleteExpiredDemos();
  const { organizationId, dispatcher } = await createDemoOrganization();
  await signInAs(res, fromNodeHeaders(req.headers), dispatcher, organizationId);
});

/** Another of the demo's users, without starting over. 404 outside a demo organization. */
demoRouter.post("/demo/switch", requireTrustedOrigin, authenticate, async (req, res) => {
  const { role } = validate(demoSwitchInputSchema, req.body);
  const actor = getActor(req);
  const user = await demoUserFor(actor, role);
  await signInAs(res, fromNodeHeaders(req.headers), user, actor.organizationId);
});
