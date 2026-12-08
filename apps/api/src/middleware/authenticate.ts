import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { roleSchema, type Role } from "@fieldops/shared";
import { auth } from "../auth";
import { prisma } from "../db/client";
import { unauthenticated } from "../lib/errors";

export type Actor = {
  userId: string;
  organizationId: string;
  role: Role;
  /** Set only for role "customer": from CustomerAccess. Null if the link is missing. */
  customerId: string | null;
};

/** A signed-in user, with or without an organization (accepting an invitation). */
export type SessionUser = { userId: string; email: string; sessionId: string };

declare module "express-serve-static-core" {
  interface Request {
    actor?: Actor;
    sessionUser?: SessionUser;
  }
}

/** The user's role and customer in the organization, or null when they are not a member. */
export const resolveActor = async (
  userId: string,
  organizationId: string,
): Promise<Actor | null> => {
  const member = await prisma.member.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  const role = roleSchema.safeParse(member?.role);
  if (!role.success) return null;

  const access =
    role.data === "customer"
      ? await prisma.customerAccess.findUnique({
          where: { organizationId_userId: { organizationId, userId } },
          select: { customerId: true },
        })
      : null;
  return { userId, organizationId, role: role.data, customerId: access?.customerId ?? null };
};

const getSession = (req: Request) => auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

/** Resolves the session into req.actor, or throws 401 UNAUTHENTICATED. */
export const authenticate = async (req: Request, _res: Response, next: NextFunction) => {
  const session = await getSession(req);
  const organizationId = session?.session.activeOrganizationId;
  const actor =
    session && organizationId ? await resolveActor(session.user.id, organizationId) : null;
  if (!actor) throw unauthenticated();
  req.actor = actor;
  next();
};

/** Only a session, no organization needed: sets req.sessionUser or throws 401. */
export const authenticateUser = async (req: Request, _res: Response, next: NextFunction) => {
  const session = await getSession(req);
  if (!session) throw unauthenticated();
  req.sessionUser = {
    userId: session.user.id,
    email: session.user.email,
    sessionId: session.session.id,
  };
  next();
};

/** For handlers behind authenticate: the actor is always set there. */
export const getActor = (req: Request): Actor => {
  if (!req.actor) throw new Error("getActor() used on a route without authenticate");
  return req.actor;
};

/** For handlers behind authenticateUser. */
export const getSessionUser = (req: Request): SessionUser => {
  if (!req.sessionUser)
    throw new Error("getSessionUser() used on a route without authenticateUser");
  return req.sessionUser;
};
