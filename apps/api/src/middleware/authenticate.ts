import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { roleSchema, type Role } from "@fieldops/shared";
import { auth } from "../auth";
import { prisma } from "../db/client";
import { sendProblem } from "../lib/problem";

export type Actor = {
  userId: string;
  organizationId: string;
  role: Role;
  /** Set only for role "customer". */
  customerId: string | null;
};

declare module "express-serve-static-core" {
  interface Request {
    actor?: Actor;
  }
}

/** Resolves the session into req.actor, or answers 401. */
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId) {
    sendProblem(res, 401, "UNAUTHENTICATED", "Sign in to continue");
    return;
  }

  const member = await prisma.member.findUnique({
    where: { organizationId_userId: { organizationId, userId: session.user.id } },
    select: { role: true },
  });
  const role = roleSchema.safeParse(member?.role);
  if (!role.success) {
    sendProblem(res, 401, "UNAUTHENTICATED", "Sign in to continue");
    return;
  }

  req.actor = {
    userId: session.user.id,
    organizationId,
    role: role.data,
    // shortcut: always null until CustomerAccess exists (FO-036)
    customerId: null,
  };
  next();
};

/** For handlers behind authenticate: the actor is always set there. */
export const getActor = (req: Request): Actor => {
  if (!req.actor) throw new Error("getActor() used on a route without authenticate");
  return req.actor;
};
