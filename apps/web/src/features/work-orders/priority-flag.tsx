import type { WorkOrderSummary } from "@fieldops/shared";
import { Flag } from "lucide-react";

/** High and urgent orders get a flag after the title; normal and low ones say nothing. */
export function PriorityFlag({ priority }: { priority: WorkOrderSummary["priority"] }) {
  if (priority !== "HIGH" && priority !== "URGENT") return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle text-xs font-medium text-destructive">
      <Flag className="size-3" aria-hidden="true" />
      {priority === "URGENT" ? "Urgent" : "High"}
    </span>
  );
}
