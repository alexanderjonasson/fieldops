import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormFieldProps = ComponentProps<typeof Input> & {
  id: string;
  label: string;
  /** Shown under the input and read by screen readers with it. */
  hint?: string;
  error?: string | undefined;
};

/**
 * Label, input and one line under it: the field error if there is one, otherwise the hint.
 * That line is wired to the input with aria-describedby; aria-invalid marks the error.
 */
export function FormField({ id, label, hint, error, ...inputProps }: FormFieldProps) {
  const note = error ?? hint;
  const noteId = `${id}-${error ? "error" : "hint"}`;

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        {...inputProps}
      />
      {note ? (
        <p
          id={noteId}
          className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}
