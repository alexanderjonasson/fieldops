import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

// Resource actions from the permission matrix (docs/ARCHITECTURE.md).
// Row scope ("only assigned orders", "only own customer") is enforced in services, not here.
const statement = {
  ...defaultStatements,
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

export const roles = {
  owner: ac.newRole({ ...ownerAc.statements, ...manageAll }),
  admin: ac.newRole({ ...adminAc.statements, ...manageAll }),
  dispatcher: ac.newRole({ ...memberAc.statements, ...manageAll }),
  technician: ac.newRole({
    ...memberAc.statements,
    customer: ["read"],
    machine: ["read"],
    workOrder: ["read", "transition"],
  }),
  customer: ac.newRole({
    ...memberAc.statements,
    customer: ["read"],
    machine: ["read"],
    workOrder: ["create", "read"],
  }),
};
