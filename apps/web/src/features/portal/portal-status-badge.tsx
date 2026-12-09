import type { PortalStatus } from "@fieldops/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { portalStatusLabel } from "./portal-status";

// The same colours as the staff StatusBadge, as an extra cue next to the label (WCAG 1.4.1).
const statusClass: Record<PortalStatus, string> = {
  RECEIVED: "border-sky-300 bg-sky-50 text-sky-900",
  SCHEDULED: "border-indigo-300 bg-indigo-50 text-indigo-900",
  IN_PROGRESS: "border-amber-300 bg-amber-50 text-amber-900",
  WAITING_FOR_PARTS: "border-orange-300 bg-orange-50 text-orange-900",
  COMPLETED: "border-emerald-300 bg-emerald-50 text-emerald-900",
  CANCELLED: "border-slate-300 bg-white text-slate-600 line-through",
};

export function PortalStatusBadge({ status }: { status: PortalStatus }) {
  return (
    <Badge variant="outline" className={cn(statusClass[status])}>
      {portalStatusLabel[status]}
    </Badge>
  );
}
