import type { MeResponse } from "@fieldops/shared";
import { prisma } from "../../db/client";
import type { Actor } from "../../middleware/authenticate";

/** GET /me, and the answer after accepting an invitation. */
export const buildMe = async (actor: Actor): Promise<MeResponse> => {
  const [user, organization] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { id: true, name: true, email: true },
    }),
    prisma.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { id: true, name: true, slug: true },
    }),
  ]);
  return {
    user,
    // shortcut: no organization is a demo until the flag exists, replaced in FO-050
    organization: { ...organization, isDemo: false },
    role: actor.role,
    customerId: actor.customerId,
  };
};
