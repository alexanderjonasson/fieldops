import type { MachineDetail } from "@fieldops/shared";
import { ArchiveRestore } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/shared/api/api-error";
import { useSetMachineArchived } from "./api";
import { formatDay } from "./format";

/** Archiving from the edit panel moves focus here. */
export const restoreMachineButtonId = "restore-machine";

/**
 * "Archived on …, no new work orders" + Restore (docs/design/machine-detail.svg). A restore
 * unmounts the banner; the machine page then moves focus to Edit.
 */
export function ArchivedBanner({
  machine,
  archivedAt,
  canRestore,
}: {
  machine: MachineDetail;
  archivedAt: string;
  canRestore: boolean;
}) {
  const restore = useSetMachineArchived(machine.id);

  // The API refuses while the customer is archived: say what to do instead.
  const customerArchived =
    restore.error instanceof ApiError &&
    restore.error.fieldErrors.some((error) => error.path === "customerId");

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/50 p-4">
      <div className="grid gap-1">
        <p className="font-medium">Archived on {formatDay(archivedAt)}</p>
        <p className="text-sm text-muted-foreground">
          It cannot get new work orders. Its service history is kept below.
        </p>
        {restore.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {customerArchived
              ? `${machine.customer.name} is archived. Restore the customer first.`
              : "The machine could not be restored. Please try again."}
          </p>
        ) : null}
      </div>
      {canRestore ? (
        <Button
          id={restoreMachineButtonId}
          variant="outline"
          disabled={restore.isPending}
          onClick={() => restore.mutate(false)}
        >
          <ArchiveRestore aria-hidden="true" />
          {restore.isPending ? "Restoring…" : "Restore"}
        </Button>
      ) : null}
    </div>
  );
}
