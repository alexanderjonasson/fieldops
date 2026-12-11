import { cn } from "@/lib/utils";

/** The FieldOps wordmark: the name, with a striped mark like the warning tape on a machine. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <span
        aria-hidden="true"
        className="h-4 w-2.5 rounded-[2px] bg-[repeating-linear-gradient(-45deg,var(--color-primary)_0_3px,var(--color-foreground)_3px_6px)]"
      />
      FieldOps
    </span>
  );
}
