import type { CreateWorkOrderInput } from "@fieldops/shared";
import { createWorkOrderInputSchema, workOrderPrioritySchema } from "@fieldops/shared";
import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/shared/api/api-error";
import { PageHeader } from "@/shared/ui/page";
import { useCreateWorkOrder, useCustomerOptions } from "./api";

type FieldErrors = Partial<Record<keyof CreateWorkOrderInput, string>>;

const priorityLabel = { LOW: "Low", NORMAL: "Normal", HIGH: "High", URGENT: "Urgent" } as const;

/** Reads the form into the shape the API expects. Empty optional fields are left out. */
const readForm = (form: HTMLFormElement): Record<string, unknown> => {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  const scheduledFor = text("scheduledFor");
  return {
    customerId: text("customerId") || undefined,
    title: text("title"),
    description: text("description"),
    priority: text("priority"),
    // datetime-local gives local time without a zone; toISOString turns it into UTC for the API.
    scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
  };
};

const toFieldErrors = (issues: { path: PropertyKey[] | string; message: string }[]) => {
  const errors: Record<string, string> = {};
  for (const { path, message } of issues) {
    const field = String(Array.isArray(path) ? path[0] : path);
    errors[field] ??= message;
  }
  return errors as FieldErrors;
};

/** /orders/new: create a work order. Validates with the shared contract schema before sending. */
export function CreateWorkOrderPage() {
  const navigate = useNavigate();
  const customers = useCustomerOptions();
  const createOrder = useCreateWorkOrder();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();

  const showErrors = (form: HTMLFormElement, next: FieldErrors) => {
    setErrors(next);
    const firstField = Object.keys(next)[0];
    const element = firstField ? form.elements.namedItem(firstField) : null;
    if (element instanceof HTMLElement) element.focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFormError(undefined);

    const parsed = createWorkOrderInputSchema.safeParse(readForm(form), {
      error: (issue) => (issue.input === undefined ? "This field is required" : undefined),
    });
    if (!parsed.success) {
      showErrors(form, toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});

    createOrder.mutate(parsed.data, {
      onSuccess: () => void navigate("/orders"),
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          showErrors(form, toFieldErrors(error.fieldErrors));
        } else {
          setFormError("The work order could not be saved. Please try again.");
        }
      },
    });
  };

  return (
    <>
      <PageHeader title="New work order" />

      <form noValidate onSubmit={onSubmit} className="max-w-xl space-y-5">
        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
          >
            {formError}
          </p>
        ) : null}

        <Field name="customerId" label="Customer" error={errors.customerId}>
          <NativeSelect
            id="customerId"
            name="customerId"
            className="w-full"
            defaultValue=""
            disabled={!customers.isSuccess}
            aria-invalid={Boolean(errors.customerId)}
            aria-describedby={describedBy("customerId", errors.customerId, customers.isError)}
          >
            <NativeSelectOption value="" disabled>
              {customers.isPending ? "Loading customers…" : "Choose a customer"}
            </NativeSelectOption>
            {customers.data?.map((customer) => (
              <NativeSelectOption key={customer.id} value={customer.id}>
                {customer.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {customers.isError ? (
            <p id="customerId-hint" className="text-sm text-muted-foreground">
              Customers could not be loaded.{" "}
              <button type="button" className="underline" onClick={() => void customers.refetch()}>
                Try again
              </button>
            </p>
          ) : null}
          {customers.isSuccess && customers.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No customers yet.{" "}
              <Link to="/customers" className="underline">
                Add a customer
              </Link>{" "}
              first.
            </p>
          ) : null}
        </Field>

        {/* shortcut: no machine picker until the machines API lands in FO-034 */}

        <Field name="title" label="Title" error={errors.title}>
          <Input
            id="title"
            name="title"
            maxLength={200}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={describedBy("title", errors.title)}
          />
        </Field>

        <Field name="description" label="Description (optional)" error={errors.description}>
          <Textarea
            id="description"
            name="description"
            rows={5}
            maxLength={5000}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={describedBy("description", errors.description)}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="priority" label="Priority" error={errors.priority}>
            <NativeSelect id="priority" name="priority" className="w-full" defaultValue="NORMAL">
              {workOrderPrioritySchema.options.map((priority) => (
                <NativeSelectOption key={priority} value={priority}>
                  {priorityLabel[priority]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>

          <Field name="scheduledFor" label="Scheduled for (optional)" error={errors.scheduledFor}>
            <Input
              id="scheduledFor"
              name="scheduledFor"
              type="datetime-local"
              aria-invalid={Boolean(errors.scheduledFor)}
              aria-describedby={describedBy("scheduledFor", errors.scheduledFor)}
            />
          </Field>
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={createOrder.isPending}>
            {createOrder.isPending ? "Creating…" : "Create work order"}
          </Button>
          <Button asChild variant="outline">
            <Link to="/orders">Cancel</Link>
          </Button>
        </div>
      </form>
    </>
  );
}

const describedBy = (name: string, error: string | undefined, hint = false) =>
  [error ? `${name}-error` : "", hint ? `${name}-hint` : ""].filter(Boolean).join(" ") || undefined;

function Field({
  name,
  label,
  error,
  children,
}: {
  name: string;
  label: string;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
