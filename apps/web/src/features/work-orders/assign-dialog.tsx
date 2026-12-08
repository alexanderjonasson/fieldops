import type { WorkOrder } from "@fieldops/shared";
import type { FormEvent } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { FormAlert } from "@/features/auth/form-alert";
import { ApiError, isVersionConflict } from "@/shared/api/api-error";
import { useAssignWorkOrder, useTechnicians } from "./api";
import { VersionConflictDialog } from "./version-conflict-dialog";

/** "Assign" or "Reassign" button with a dialog that picks a technician. */
export function AssignDialog({ order }: { order: WorkOrder }) {
  const [open, setOpen] = useState(false);
  const technicians = useTechnicians();
  const assign = useAssignWorkOrder(order.id);
  const [error, setError] = useState<string>();

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setError(undefined);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const assigneeId = new FormData(event.currentTarget).get("assigneeId");
    if (typeof assigneeId !== "string" || !assigneeId) {
      setError("Choose a technician.");
      return;
    }
    assign.mutate(
      { assigneeId, version: order.version },
      {
        onSuccess: () => setOpen(false),
        onError: (failure) => {
          // A conflict closes this form; VersionConflictDialog takes over.
          if (isVersionConflict(failure)) return setOpen(false);
          setError(
            failure instanceof ApiError
              ? (failure.fieldErrors[0]?.message ?? failure.message)
              : "Could not assign the work order. Try again.",
          );
        },
      },
    );
  };

  const noTechnicians = technicians.data?.length === 0;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            {order.assignee ? "Reassign" : "Assign"}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={onSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>
                {order.assignee ? "Reassign" : "Assign"} {order.number}
              </DialogTitle>
              <DialogDescription>The technician sees the order under My orders.</DialogDescription>
            </DialogHeader>

            {error ? <FormAlert>{error}</FormAlert> : null}

            <div className="grid gap-1.5">
              <Label htmlFor="assigneeId">Technician</Label>
              <NativeSelect
                id="assigneeId"
                name="assigneeId"
                defaultValue={order.assignee?.id ?? ""}
                disabled={!technicians.data || noTechnicians}
              >
                <NativeSelectOption value="">
                  {technicians.isPending ? "Loading technicians…" : "Choose a technician"}
                </NativeSelectOption>
                {technicians.data?.map((technician) => (
                  <NativeSelectOption key={technician.userId} value={technician.userId}>
                    {technician.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {noTechnicians ? (
                <p className="text-sm text-muted-foreground">
                  There are no technicians in your organization yet.
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={assign.isPending || noTechnicians}>
                {assign.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <VersionConflictDialog error={assign.error} onReload={assign.reset} />
    </>
  );
}
