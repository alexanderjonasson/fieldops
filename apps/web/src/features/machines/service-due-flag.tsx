import type { Machine } from "@fieldops/shared";
import { Gauge } from "lucide-react";
import { cn } from "@/lib/utils";
import { isServiceDue } from "./format";

/** A machine whose meter is at, or close to, the next service reading. Nothing otherwise. */
export function ServiceDueFlag({
  machine,
  className,
}: {
  machine: Pick<Machine, "hourMeter" | "nextServiceHours">;
  className?: string;
}) {
  if (!isServiceDue(machine)) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 align-middle text-xs font-medium text-destructive",
        className,
      )}
    >
      <Gauge className="size-3" aria-hidden="true" />
      Service due
    </span>
  );
}
