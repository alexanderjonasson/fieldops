import type { TimeEntry } from "@fieldops/shared";
import { createTimeEntryInputSchema } from "@fieldops/shared";
import { Plus, X } from "lucide-react";
import type { FormEvent } from "react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { focusFirstError, toFieldErrors, type FieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { ApiError } from "@/shared/api/api-error";
import { FormField } from "@/shared/ui/form-field";
import { useDeleteTimeEntry, useLogTime, useTimeEntries } from "./api";
import { formatMinutes } from "./format-minutes";

const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** Today in the user's own time zone, as YYYY-MM-DD for the date input. */
const localToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

type TimeSectionProps = {
  workOrderId: string;
  /** The signed-in user, to offer removing their own entries. */
  userId: string | undefined;
  /** Office roles and the assigned technician log time, until the order is invoiced or cancelled. */
  canLog: boolean;
};

/** Logged time on the order detail page. Never rendered for customer users (FO-042). */
export function TimeSection({ workOrderId, userId, canLog }: TimeSectionProps) {
  const entries = useTimeEntries(workOrderId);
  const remove = useDeleteTimeEntry(workOrderId);
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // The button and the rows unmount, so focus moves on instead of falling back to the page (FO-054).
  const closeForm = () => {
    flushSync(() => setAdding(false));
    addButton.current?.focus();
  };

  return (
    <section aria-labelledby="time-heading" className="rounded-lg border p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="time-heading" ref={heading} tabIndex={-1} className="font-semibold outline-none">
          Time{" "}
          {entries.data ? (
            <span className="font-normal text-muted-foreground">
              {formatMinutes(entries.data.totalMinutes)}
            </span>
          ) : null}
        </h2>
        {canLog && !adding ? (
          <Button ref={addButton} variant="outline" size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            Add time
          </Button>
        ) : null}
      </div>

      {adding ? <LogTimeForm workOrderId={workOrderId} onDone={closeForm} /> : null}

      {entries.isPending ? <Skeleton className="h-12 w-full" /> : null}
      {entries.isError ? (
        <p className="text-sm text-muted-foreground">Could not load the time entries.</p>
      ) : null}
      {remove.error ? (
        <FormAlert>{remove.error.message || "Could not remove the entry. Try again."}</FormAlert>
      ) : null}
      {entries.data?.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No time logged yet.</p>
      ) : null}

      {entries.data && entries.data.items.length > 0 ? (
        <ul className="grid gap-1">
          {entries.data.items.map((entry) => (
            <TimeRow
              key={entry.id}
              entry={entry}
              canRemove={canLog && entry.user.id === userId}
              onRemove={() =>
                remove.mutate(entry.id, { onSuccess: () => heading.current?.focus() })
              }
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function TimeRow({
  entry,
  canRemove,
  onRemove,
}: {
  entry: TimeEntry;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const summary = `${day.format(new Date(entry.workedOn))} · ${entry.user.name} · ${formatMinutes(entry.minutes)}`;
  return (
    <li className="flex min-h-11 items-center gap-3 text-sm">
      <span className="flex-1">
        <time dateTime={entry.workedOn}>{summary}</time>
        {entry.note ? <span className="text-muted-foreground"> · {entry.note}</span> : null}
      </span>
      {canRemove ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove ${formatMinutes(entry.minutes)} on ${day.format(new Date(entry.workedOn))}`}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  );
}

type LogTimeErrors = FieldErrors<{ minutes: number; workedOn: string; note: string }>;

function LogTimeForm({ workOrderId, onDone }: { workOrderId: string; onDone: () => void }) {
  const logTime = useLogTime(workOrderId);
  const [errors, setErrors] = useState<LogTimeErrors>({});
  const [formError, setFormError] = useState<string>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => {
      const value = data.get(name);
      return typeof value === "string" ? value : "";
    };
    const parsed = createTimeEntryInputSchema.safeParse({
      // An empty field becomes 0, so it gets the "more than 0 minutes" message.
      minutes: Number(text("minutes")),
      workedOn: text("workedOn") || undefined,
      note: text("note"),
    });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error.issues));
      requestAnimationFrame(() => focusFirstError(form));
      return;
    }
    setErrors({});
    logTime.mutate(parsed.data, {
      onSuccess: onDone,
      onError: (failure) => {
        if (failure instanceof ApiError && failure.fieldErrors.length > 0) {
          setErrors(toFieldErrors(failure.fieldErrors));
          requestAnimationFrame(() => focusFirstError(form));
        } else {
          setFormError(failure.message || "Could not log the time. Try again.");
        }
      },
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mb-4 grid gap-3 rounded-md bg-muted/40 p-3">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          id="time-minutes"
          autoFocus
          name="minutes"
          label="Minutes"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          hint="For example 90 for 1 h 30 min."
          error={errors.minutes}
        />
        <FormField
          id="time-worked-on"
          name="workedOn"
          label="Day"
          type="date"
          defaultValue={localToday()}
          error={errors.workedOn}
        />
      </div>
      <FormField
        id="time-note"
        name="note"
        label="Note (optional)"
        maxLength={500}
        error={errors.note}
      />
      <div className="flex gap-2">
        <Button type="submit" disabled={logTime.isPending}>
          {logTime.isPending ? "Saving…" : "Log time"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
