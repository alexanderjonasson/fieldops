import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";
import type { Role } from "@fieldops/shared";
import { forbidden } from "../../lib/errors";

// Resource actions from the permission matrix (docs/ARCHITECTURE.md).
// Row scope ("only assigned orders", "only own customer") is enforced in services, not here.
const statement = {
  ...defaultStatements,
  // "read" is ours: listing members (members page, assign dialog). The rest are Better Auth's.
  member: [...defaultStatements.member, "read"],
  customer: ["create", "read", "update", "archive"],
  machine: ["create", "read", "update", "archive"],
  workOrder: ["create", "read", "update", "assign", "transition"],
} as const;

export const ac = createAccessControl(statement);

const manageAll = {
  customer: ["create", "read", "update", "archive"],
  machine: ["create", "read", "update", "archive"],
  workOrder: ["create", "read", "update", "assign", "transition"],
} as const;

type Permissions = Parameters<ReturnType<typeof ac.newRole>["authorize"]>[0];

/** Throws 403 FORBIDDEN when the role may not perform the action (ADR-008). */
export const assertCan = (role: Role, permissions: Permissions) => {
  if (!roles[role].authorize(permissions).success) throw forbidden();
};

export const roles = {
  owner: ac.newRole({
    ...ownerAc.statements,
    ...manageAll,
    member: [...ownerAc.statements.member, "read"],
  }),
  admin: ac.newRole({
    ...adminAc.statements,
    ...manageAll,
    member: [...adminAc.statements.member, "read"],
  }),
  // Dispatchers list members to assign work orders, but cannot invite or change them.
  dispatcher: ac.newRole({ ...memberAc.statements, ...manageAll, member: ["read"] }),
  technician: ac.newRole({
    ...memberAc.statements,
    customer: ["read"],
    machine: ["read"],
    workOrder: ["read", "transition"],
  }),
  // Customer users read their machines and orders through /portal, whose shapes leave out
  // internal fields (FO-045). The internal machine and work order endpoints are 403 for them.
  customer: ac.newRole({
    ...memberAc.statements,
    customer: ["read"],
    machine: [],
    workOrder: ["create"],
  }),
};
