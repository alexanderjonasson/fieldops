import type { WorkOrderStatus } from "@fieldops/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusLabel } from "./status-label";

// Colour is a secondary cue on top of the label. Dark text on light backgrounds keeps contrast above 4.5:1.
const statusClass: Record<WorkOrderStatus, string> = {
  NEW: "border-sky-300 bg-sky-50 text-sky-900",
  ASSIGNED: "border-indigo-300 bg-indigo-50 text-indigo-900",
  IN_PROGRESS: "border-amber-300 bg-amber-50 text-amber-900",
  WAITING_FOR_PARTS: "border-orange-300 bg-orange-50 text-orange-900",
  COMPLETED: "border-emerald-300 bg-emerald-50 text-emerald-900",
  INVOICED: "border-slate-300 bg-slate-50 text-slate-800",
  CANCELLED: "border-slate-300 bg-white text-slate-600 line-through",
};

/** Work order status as a badge: the text label always, colour only as an extra cue (WCAG 1.4.1). */
export function StatusBadge({
  status,
  className,
}: {
  status: WorkOrderStatus;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn(statusClass[status], className)}>
      {statusLabel[status]}
    </Badge>
  );
}
