import type { PortalStatus } from "@fieldops/shared";

/** Statuses in the customer's words (docs/design/portal.svg). */
export const portalStatusLabel: Record<PortalStatus, string> = {
  RECEIVED: "Received",
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In progress",
  WAITING_FOR_PARTS: "Waiting for parts",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
