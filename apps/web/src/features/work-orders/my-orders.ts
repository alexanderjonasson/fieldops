import type { WorkOrderPriority, WorkOrderStatus, WorkOrderSummary } from "@fieldops/shared";

export type MyOrdersTab = "active" | "completed";

// docs/design/my-orders.svg: what the technician is doing now first, then what is next.
const activeRank: Partial<Record<WorkOrderStatus, number>> = {
  IN_PROGRESS: 0,
  ASSIGNED: 1,
  WAITING_FOR_PARTS: 2,
};
const doneStatuses = new Set<WorkOrderStatus>(["COMPLETED", "INVOICED"]);
const priorityRank: Record<WorkOrderPriority, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };

/** Scheduled time if there is one, otherwise when the order was created. */
const dueAt = (order: WorkOrderSummary) => order.scheduledFor ?? order.createdAt;

/**
 * Active: by status (in progress, assigned, waiting for parts), then priority, then the earliest
 * date. Completed: newest first. Cancelled orders are in neither tab.
 */
export const myOrdersFor = (orders: WorkOrderSummary[], tab: MyOrdersTab): WorkOrderSummary[] =>
  tab === "active"
    ? orders
        .filter((order) => activeRank[order.status] !== undefined)
        .sort(
          (a, b) =>
            (activeRank[a.status] ?? 0) - (activeRank[b.status] ?? 0) ||
            priorityRank[a.priority] - priorityRank[b.priority] ||
            dueAt(a).localeCompare(dueAt(b)),
        )
    : orders
        .filter((order) => doneStatuses.has(order.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
