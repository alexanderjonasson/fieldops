import type { CreateWorkOrderInput } from "@fieldops/shared";
import { createWorkOrderInputSchema, workOrderPrioritySchema } from "@fieldops/shared";
import type { FormEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { useMachineOptions } from "@/features/machines/api";
import { ApiError } from "@/shared/api/api-error";
import { FormField } from "@/shared/ui/form-field";
import { PageHeader } from "@/shared/ui/page";
import { useCreateWorkOrder, useCustomerOptions } from "./api";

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
    machineId: text("machineId") || undefined,
    title: text("title"),
    description: text("description"),
    priority: text("priority"),
    // datetime-local gives local time without a zone; toISOString turns it into UTC for the API.
    scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
  };
};

/** /orders/new: create a work order. Validates with the shared contract schema before sending. */
export function CreateWorkOrderPage() {
  const navigate = useNavigate();
  const customers = useCustomerOptions();
  // From a machine page: /orders/new?customerId=…&machineId=… fills both in.
  const [searchParams] = useSearchParams();
  const initialCustomerId = searchParams.get("customerId") ?? "";
  const initialMachineId = searchParams.get("machineId") ?? "";
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const machines = useMachineOptions(customerId);
  const createOrder = useCreateWorkOrder();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors<CreateWorkOrderInput>>({});
  const [formError, setFormError] = useState<string>();
  // A time that has passed is allowed, e.g. to record a visit afterwards, but say so (FO-076).
  const [scheduledInPast, setScheduledInPast] = useState(false);

  const showErrors = (next: FieldErrors<CreateWorkOrderInput>) => {
    setErrors(next);
    // After React has rendered aria-invalid on the fields.
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);

    const parsed = createWorkOrderInputSchema.safeParse(readForm(event.currentTarget), {
      error: (issue) => (issue.input === undefined ? "This field is required" : undefined),
    });
    if (!parsed.success) {
      showErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});

    createOrder.mutate(parsed.data, {
      onSuccess: () => void navigate("/orders"),
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          showErrors(toFieldErrors(error.fieldErrors));
        } else {
          setFormError("The work order could not be saved. Please try again.");
        }
      },
    });
  };

  return (
    <>
      <PageHeader title="New work order" />

      <form
        ref={formRef}
        noValidate
        onSubmit={onSubmit}
        className="max-w-2xl space-y-5 rounded-lg border bg-card p-5 sm:p-6"
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <Field name="customerId" label="Customer" error={errors.customerId}>
          <NativeSelect
            id="customerId"
            name="customerId"
            className="w-full"
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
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

        <Field name="machineId" label="Machine (optional)" error={errors.machineId}>
          {/* key: a new customer starts with no machine; remount once options arrive so defaultValue applies */}
          <NativeSelect
            key={`${customerId}:${machines.isSuccess}`}
            id="machineId"
            name="machineId"
            className="w-full"
            defaultValue={customerId === initialCustomerId ? initialMachineId : ""}
            disabled={!machines.isSuccess}
            aria-invalid={Boolean(errors.machineId)}
            aria-describedby={describedBy("machineId", errors.machineId, true)}
          >
            <NativeSelectOption value="">
              {machines.isLoading ? "Loading machines…" : "No machine"}
            </NativeSelectOption>
            {machines.data?.map((machine) => (
              <NativeSelectOption key={machine.id} value={machine.id}>
                {machine.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <p id="machineId-hint" className="text-sm text-muted-foreground">
            {customerId === ""
              ? "Choose a customer first."
              : machines.isError
                ? "Machines could not be loaded."
                : machines.data?.length === 0
                  ? "This customer has no machines."
                  : "The machine the order is about, if any."}
          </p>
        </Field>

        <FormField id="title" name="title" label="Title" maxLength={200} error={errors.title} />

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

          <FormField
            id="scheduledFor"
            name="scheduledFor"
            type="datetime-local"
            label="Scheduled for (optional)"
            error={errors.scheduledFor}
            hint={
              scheduledInPast
                ? "This time has already passed. You can still save it, for example for a visit that already happened."
                : undefined
            }
            onChange={(event) => {
              const value = event.currentTarget.value;
              setScheduledInPast(value !== "" && new Date(value).getTime() < Date.now());
            }}
          />
        </div>

        <div className="-mx-5 flex gap-2 border-t px-5 pt-5 sm:-mx-6 sm:px-6">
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
