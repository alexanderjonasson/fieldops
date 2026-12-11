import type { WorkOrderStatus } from "@fieldops/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusLabel } from "./status-label";

/** A coloured dot before the label, as in most work order tools. */
const dot =
  "gap-1.5 border-transparent font-medium before:size-1.5 before:shrink-0 before:rounded-full before:content-['']";

// Colour is a secondary cue on top of the label. Dark text on light backgrounds keeps contrast above 4.5:1.
const statusClass: Record<WorkOrderStatus, string> = {
  NEW: "bg-sky-100 text-sky-900 before:bg-sky-500 dark:bg-sky-950 dark:text-sky-200",
  ASSIGNED:
    "bg-indigo-100 text-indigo-900 before:bg-indigo-500 dark:bg-indigo-950 dark:text-indigo-200",
  IN_PROGRESS:
    "bg-amber-100 text-amber-900 before:bg-amber-500 dark:bg-amber-950 dark:text-amber-200",
  WAITING_FOR_PARTS:
    "bg-orange-100 text-orange-900 before:bg-orange-500 dark:bg-orange-950 dark:text-orange-200",
  COMPLETED:
    "bg-emerald-100 text-emerald-900 before:bg-emerald-500 dark:bg-emerald-950 dark:text-emerald-200",
  INVOICED: "bg-slate-100 text-slate-800 before:bg-slate-500 dark:bg-slate-800 dark:text-slate-300",
  CANCELLED:
    "bg-slate-100 text-slate-600 line-through before:bg-slate-400 dark:bg-slate-800 dark:text-slate-400",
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
    <Badge variant="outline" className={cn(dot, statusClass[status], className)}>
      {statusLabel[status]}
    </Badge>
  );
}
