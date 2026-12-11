import type { CreateMachineInput, Machine } from "@fieldops/shared";
import { createMachineInputSchema } from "@fieldops/shared";
import type { FormEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { useCustomerOptions } from "@/features/work-orders/api";
import { ApiError } from "@/shared/api/api-error";
import { ArchiveButton } from "@/shared/ui/archive-button";
import { FormField } from "@/shared/ui/form-field";
import { focusAfterClose } from "@/shared/ui/focus-after-close";
import { useCreateMachine, useMachine, useSetMachineArchived, useUpdateMachine } from "./api";
import { restoreMachineButtonId } from "./archived-banner";
import { useCanEditMachines } from "./use-can-edit-machines";

/**
 * Where the panel came from, and the link to focus when it closes. The panel is a route, not
 * a Radix trigger, and Radix's own focus return runs while the page is still inert.
 */
const useClosePanel = (id: string | undefined) => {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [path, opener] = id
    ? [`/machines/${id}`, `a[href="/machines/${CSS.escape(id)}/edit"]`]
    : [`/machines${search}`, 'a[href^="/machines/new"]'];
  /** `focus`: another element to focus, when the opener is gone (Edit hides on archive). */
  return (focus?: string) => {
    void navigate(path);
    focusAfterClose(focus ?? opener);
  };
};

/** /machines/new over the list, /machines/:id/edit over the machine page (full width on phones). */
export function MachineFormSheet() {
  const { id } = useParams();
  const canEdit = useCanEditMachines();
  const close = useClosePanel(id);
  const { search } = useLocation();

  // Technicians can read but not edit: a typed URL goes back where it came from.
  if (!canEdit) return <Navigate to={id ? `/machines/${id}` : `/machines${search}`} replace />;

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>{id ? "Edit machine" : "New machine"}</SheetTitle>
          <SheetDescription>Fields marked * are required.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          {id ? <EditMachine id={id} onDone={close} /> : <MachineForm onDone={close} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

type OnDone = (focus?: string) => void;

function EditMachine({ id, onDone }: { id: string; onDone: OnDone }) {
  const machine = useMachine(id);

  if (machine.isPending) {
    return (
      <div aria-busy="true" className="space-y-4">
        <span className="sr-only">Loading machine…</span>
        {[1, 2, 3, 4, 5].map((row) => (
          <Skeleton key={row} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (machine.isError) {
    return (
      <div className="space-y-4">
        <FormAlert>The machine could not be loaded.</FormAlert>
        <Button variant="outline" onClick={() => void machine.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return <MachineForm key={machine.data.id} machine={machine.data} onDone={onDone} />;
}

/** Every field as text. Empty optional fields are sent as "", which clears them on edit. */
const readForm = (form: HTMLFormElement): Record<string, string> => {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return Object.fromEntries(
    [
      "customerId",
      "name",
      "model",
      "serialNumber",
      "location",
      "installedOn",
      "hourMeter",
      "nextServiceHours",
      "notes",
    ].map((name) => [name, text(name)]),
  );
};

function MachineForm({ machine, onDone }: { machine?: Machine; onDone: OnDone }) {
  const customers = useCustomerOptions();
  const create = useCreateMachine();
  const update = useUpdateMachine(machine?.id ?? "");
  const archive = useSetMachineArchived(machine?.id ?? "");
  const save = machine ? update : create;
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors<CreateMachineInput>>({});
  const [formError, setFormError] = useState<string>();

  const showErrors = (next: FieldErrors<CreateMachineInput>) => {
    setErrors(next);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);

    const parsed = createMachineInputSchema.safeParse(readForm(event.currentTarget), {
      error: (issue) =>
        issue.path?.[0] === "customerId" && !issue.input ? "Customer is required" : undefined,
    });
    if (!parsed.success) {
      showErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});

    save.mutate(parsed.data, {
      onSuccess: () => onDone(),
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          showErrors(toFieldErrors(error.fieldErrors));
        } else {
          setFormError("The machine could not be saved. Please try again.");
        }
      },
    });
  };

  // An archived customer is not in the options, but a machine may still belong to one.
  const currentCustomer = machine?.customer;
  const options = customers.data ?? [];
  const showCurrent = currentCustomer && !options.some((c) => c.id === currentCustomer.id);

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Field name="customerId" label="Customer *" error={errors.customerId}>
        <NativeSelect
          id="customerId"
          name="customerId"
          className="w-full"
          defaultValue={machine?.customer.id ?? ""}
          // Remount when the options arrive, so defaultValue picks the machine's customer.
          key={customers.isSuccess ? "loaded" : "loading"}
          autoFocus={!machine}
          aria-invalid={errors.customerId ? true : undefined}
          aria-describedby={errors.customerId ? "customerId-error" : undefined}
        >
          <NativeSelectOption value="" disabled>
            {customers.isPending ? "Loading customers…" : "Choose a customer"}
          </NativeSelectOption>
          {showCurrent ? (
            <NativeSelectOption value={currentCustomer.id}>
              {currentCustomer.name}
            </NativeSelectOption>
          ) : null}
          {options.map((customer) => (
            <NativeSelectOption key={customer.id} value={customer.id}>
              {customer.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      <FormField
        id="name"
        name="name"
        label="Name *"
        required
        maxLength={200}
        // Edit: the form mounts after the machine loads, when the panel already has focus.
        autoFocus={Boolean(machine)}
        defaultValue={machine?.name}
        error={errors.name}
      />
      <FormField
        id="model"
        name="model"
        label="Model"
        maxLength={100}
        defaultValue={machine?.model ?? ""}
        error={errors.model}
      />
      <FormField
        id="serialNumber"
        name="serialNumber"
        label="Serial number"
        maxLength={100}
        defaultValue={machine?.serialNumber ?? ""}
        error={errors.serialNumber}
      />
      <FormField
        id="location"
        name="location"
        label="Location"
        maxLength={200}
        hint="Where the machine stands at the customer, e.g. Kitchen, back wall"
        defaultValue={machine?.location ?? ""}
        error={errors.location}
      />
      <FormField
        id="installedOn"
        name="installedOn"
        type="date"
        label="Installed"
        defaultValue={machine?.installedOn ?? ""}
        error={errors.installedOn}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="hourMeter"
          name="hourMeter"
          label="Hour meter"
          inputMode="numeric"
          hint="Engine hours, as last read"
          defaultValue={machine?.hourMeter ?? ""}
          error={errors.hourMeter}
        />
        <FormField
          id="nextServiceHours"
          name="nextServiceHours"
          label="Next service at"
          inputMode="numeric"
          hint="Meter reading, e.g. 2500"
          defaultValue={machine?.nextServiceHours ?? ""}
          error={errors.nextServiceHours}
        />
      </div>
      <Field name="notes" label="Notes" error={errors.notes}>
        <Textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={2000}
          defaultValue={machine?.notes ?? ""}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errors.notes ? "notes-error" : undefined}
        />
      </Field>

      <div className="flex flex-wrap justify-between gap-2">
        {machine ? (
          <ArchiveButton
            name={machine.name}
            description="It is hidden from lists and cannot get new work orders. Its service history is kept, and you can restore it at any time."
            pending={archive.isPending}
            onConfirm={() => {
              setFormError(undefined);
              // The machine page shows the archived banner: focus its Restore button.
              archive.mutate(true, {
                onSuccess: () => onDone(`#${restoreMachineButtonId}`),
                onError: () => setFormError("The machine could not be archived. Please try again."),
              });
            }}
          />
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onDone()}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : machine ? "Save" : "Create machine"}
          </Button>
        </div>
      </div>
    </form>
  );
}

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
    <div className="grid gap-1.5">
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
