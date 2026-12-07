import { z } from "zod";
import type { Role } from "./schemas/me";
import type { WorkOrderStatus } from "./schemas/work-orders";

/**
 * Work order status machine (US-24). One pure definition used by the API to enforce the rules
 * and by the web to show only the buttons that will work.
 *
 *   NEW → ASSIGNED → IN_PROGRESS ⇄ WAITING_FOR_PARTS → COMPLETED → INVOICED
 *   NEW, ASSIGNED → CANCELLED
 *
 * It only knows status, role and whether the actor is the assignee. Other rules live where
 * their data is: the checklist must be done before "complete" (FO-041), and the API checks
 * the row belongs to the actor's organization (ADR-008).
 */
export const workOrderActionSchema = z.enum([
  "assign",
  "start",
  "waitForParts",
  "resume",
  "complete",
  "invoice",
  "cancel",
]);
export type WorkOrderAction = z.infer<typeof workOrderActionSchema>;

/** Who is acting. `isAssignee` is true when the actor is the order's assigned technician. */
export type WorkOrderActor = { role: Role; isAssignee: boolean };

type Transition = {
  from: readonly WorkOrderStatus[];
  to: WorkOrderStatus;
  /** Office roles may always do it; technicians only on orders assigned to them. */
  technician: boolean;
};

const transitions: Record<WorkOrderAction, Transition> = {
  assign: { from: ["NEW"], to: "ASSIGNED", technician: false },
  start: { from: ["ASSIGNED"], to: "IN_PROGRESS", technician: true },
  waitForParts: { from: ["IN_PROGRESS"], to: "WAITING_FOR_PARTS", technician: true },
  resume: { from: ["WAITING_FOR_PARTS"], to: "IN_PROGRESS", technician: true },
  complete: { from: ["IN_PROGRESS", "WAITING_FOR_PARTS"], to: "COMPLETED", technician: true },
  invoice: { from: ["COMPLETED"], to: "INVOICED", technician: false },
  cancel: { from: ["NEW", "ASSIGNED"], to: "CANCELLED", technician: false },
};

const isAllowedActor = ({ role, isAssignee }: WorkOrderActor, transition: Transition) => {
  switch (role) {
    case "owner":
    case "admin":
    case "dispatcher":
      return true;
    case "technician":
      return transition.technician && isAssignee;
    case "customer":
      return false;
  }
};

/** The status after `action`, or null when the action is not allowed from `status` for this actor. */
export const nextStatus = (
  status: WorkOrderStatus,
  action: WorkOrderAction,
  actor: WorkOrderActor,
): WorkOrderStatus | null => {
  const transition = transitions[action];
  return transition.from.includes(status) && isAllowedActor(actor, transition)
    ? transition.to
    : null;
};

/** Every action this actor may take on an order in `status`, in workflow order. */
export const allowedActions = (status: WorkOrderStatus, actor: WorkOrderActor): WorkOrderAction[] =>
  workOrderActionSchema.options.filter((action) => nextStatus(status, action, actor) !== null);
