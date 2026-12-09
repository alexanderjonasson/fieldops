import type { MeResponse } from "@fieldops/shared";
import { prisma } from "../../db/client";
import type { Actor } from "../../middleware/authenticate";

/** GET /me, and the answer after accepting an invitation. */
export const buildMe = async (actor: Actor): Promise<MeResponse> => {
  const [user, organization, demo] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { id: true, name: true, email: true },
    }),
    prisma.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { id: true, name: true, slug: true },
    }),
    prisma.demoOrganization.findUnique({
      where: { organizationId: actor.organizationId },
      select: { organizationId: true },
    }),
  ]);
  return {
    user,
    // A demo organization from POST /demo: the web app shows the role switcher (FO-050).
    organization: { ...organization, isDemo: demo !== null },
    role: actor.role,
    customerId: actor.customerId,
  };
};
