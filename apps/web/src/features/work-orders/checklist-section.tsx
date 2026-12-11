import type { ChecklistItem } from "@fieldops/shared";
import { createChecklistItemInputSchema } from "@fieldops/shared";
import { X } from "lucide-react";
import type { FormEvent } from "react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert } from "@/features/auth/form-alert";
import {
  useAddChecklistItem,
  useChecklist,
  useDeleteChecklistItem,
  useUpdateChecklistItem,
} from "./api";

type ChecklistSectionProps = {
  workOrderId: string;
  /** Office roles add, rename and remove items. */
  canPlan: boolean;
  /** Office roles and the assigned technician tick items. */
  canTick: boolean;
  /** A completed, invoiced or cancelled order keeps its checklist as it was. */
  closed: boolean;
};

/** The checklist on the order detail page (docs/design/order-detail.svg). */
export function ChecklistSection({ workOrderId, canPlan, canTick, closed }: ChecklistSectionProps) {
  const checklist = useChecklist(workOrderId);
  const update = useUpdateChecklistItem(workOrderId);
  const remove = useDeleteChecklistItem(workOrderId);
  const items = checklist.data ?? [];
  const doneCount = items.filter((item) => item.done).length;
  const failure = update.error ?? remove.error;
  // The removed row took focus with it: put it on the heading instead of the page (FO-054).
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <section aria-labelledby="checklist-heading" className="p-5">
      <h2
        id="checklist-heading"
        ref={heading}
        tabIndex={-1}
        className="mb-3 font-semibold outline-none"
      >
        Checklist{" "}
        {items.length > 0 ? (
          <span className="font-normal text-muted-foreground">
            {doneCount} / {items.length}
          </span>
        ) : null}
      </h2>
      {items.length > 0 ? (
        <div aria-hidden="true" className="mb-3 h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{ width: `${(doneCount / items.length) * 100}%` }}
          />
        </div>
      ) : null}

      {checklist.isPending ? <Skeleton className="h-16 w-full" /> : null}
      {checklist.isError ? (
        <p className="text-sm text-muted-foreground">Could not load the checklist.</p>
      ) : null}
      {failure ? (
        <div className="mb-3">
          <FormAlert>{failure.message || "Could not save the checklist. Try again."}</FormAlert>
        </div>
      ) : null}

      {checklist.data && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No checklist for this order.</p>
      ) : null}

      {items.length > 0 ? (
        <ul className="grid gap-1">
          {items.map((item) => (
            <ChecklistRow
              key={item.id}
              item={item}
              canTick={canTick && !closed}
              canRemove={canPlan && !closed}
              onTick={(done) => update.mutate({ itemId: item.id, done })}
              onRemove={() => remove.mutate(item.id, { onSuccess: () => heading.current?.focus() })}
            />
          ))}
        </ul>
      ) : null}

      {canPlan && !closed && checklist.data ? <AddItemForm workOrderId={workOrderId} /> : null}
    </section>
  );
}

function ChecklistRow({
  item,
  canTick,
  canRemove,
  onTick,
  onRemove,
}: {
  item: ChecklistItem;
  canTick: boolean;
  canRemove: boolean;
  onTick: (done: boolean) => void;
  onRemove: () => void;
}) {
  const id = `checklist-${item.id}`;
  return (
    <li className="group flex min-h-11 items-center gap-3">
      <input
        id={id}
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        checked={item.done}
        disabled={!canTick}
        onChange={(event) => onTick(event.target.checked)}
      />
      <label htmlFor={id} className="flex-1">
        {item.label}
        {item.doneBy ? (
          <span className="block text-xs text-muted-foreground">Done by {item.doneBy.name}</span>
        ) : null}
      </label>
      {canRemove ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove "${item.label}"`}
          // Shown on hover and focus with a mouse; always shown on touch screens, which cannot hover.
          className="text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  );
}

function AddItemForm({ workOrderId }: { workOrderId: string }) {
  const add = useAddChecklistItem(workOrderId);
  const [error, setError] = useState<string>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = createChecklistItemInputSchema.safeParse({
      label: new FormData(form).get("label"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    add.mutate(parsed.data, {
      onSuccess: () => form.reset(),
      onError: (failure) => setError(failure.message || "Could not add the item. Try again."),
    });
  };

  return (
    <form onSubmit={onSubmit} className="mt-3 grid gap-1.5">
      <Label htmlFor="checklist-label" className="sr-only">
        New checklist item
      </Label>
      <div className="flex gap-2">
        <Input
          id="checklist-label"
          name="label"
          maxLength={200}
          placeholder="Add a step, e.g. Test run 10 min"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "checklist-label-error" : undefined}
        />
        <Button type="submit" variant="outline" disabled={add.isPending}>
          Add
        </Button>
      </div>
      {error ? (
        <p id="checklist-label-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
