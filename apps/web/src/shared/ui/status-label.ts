import type { WorkOrderStatus } from "@fieldops/shared";

/** Human-readable work order statuses. StatusBadge always shows this text, never colour alone. */
export const statusLabel: Record<WorkOrderStatus, string> = {
  NEW: "New",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  WAITING_FOR_PARTS: "Waiting for parts",
  COMPLETED: "Completed",
  INVOICED: "Invoiced",
  CANCELLED: "Cancelled",
};
