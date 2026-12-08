import { useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { isVersionConflict } from "@/shared/api/api-error";
import { workOrdersQueryKey } from "./api";

/**
 * Opens when a change failed with 409 VERSION_CONFLICT (ADR-010). Nothing is retried: the user
 * reloads, sees what the other person changed and decides again, so nothing is overwritten.
 */
export function VersionConflictDialog({
  error,
  onReload,
}: {
  error: unknown;
  /** Clears the failed mutation, which closes the dialog. */
  onReload: () => void;
}) {
  const queryClient = useQueryClient();

  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: workOrdersQueryKey });
    onReload();
  };

  return (
    <AlertDialog
      open={isVersionConflict(error)}
      onOpenChange={(open) => {
        if (!open) reload();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>This work order was changed</AlertDialogTitle>
          <AlertDialogDescription>
            Someone else saved a change while you had it open, so your change was not saved. Reload
            to see the latest version, then try again if it is still needed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={reload}>Reload</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
