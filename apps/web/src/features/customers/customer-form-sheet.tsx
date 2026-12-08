import type { CreateCustomerInput, Customer } from "@fieldops/shared";
import { createCustomerInputSchema } from "@fieldops/shared";
import { ArchiveRestore } from "lucide-react";
import type { FormEvent } from "react";
import { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { ApiError } from "@/shared/api/api-error";
import { formatDay } from "@/features/machines/format";
import { ArchiveButton } from "@/shared/ui/archive-button";
import { FormField } from "@/shared/ui/form-field";
import { useCreateCustomer, useCustomer, useSetCustomerArchived, useUpdateCustomer } from "./api";
import { useCanEditCustomers } from "./use-can-edit-customers";

/**
 * Back to the list with its search params, so the list looks the same as before the panel.
 * Then focus goes back to the link that opened the panel: the panel is a route, not a Radix
 * trigger, and Radix's own focus return runs while the list is still inert behind the overlay.
 */
const useClosePanel = (id: string | undefined) => {
  const navigate = useNavigate();
  const { search } = useLocation();
  /** `focus`: another element to focus, when the opener is gone (an archived row). */
  return (focus?: string) => {
    void navigate(`/customers${search}`);
    requestAnimationFrame(() => {
      const opener =
        focus ??
        (id ? `a[href^="/customers/${CSS.escape(id)}/edit"]` : 'a[href^="/customers/new"]');
      // The table and the mobile cards both have the link: focus the one that is visible.
      const links = [...document.querySelectorAll<HTMLElement>(opener)];
      links.find((link) => link.getClientRects().length > 0)?.focus();
    });
  };
};

/** /customers/new and /customers/:id/edit: a side panel over the list (full width on phones). */
export function CustomerFormSheet() {
  const { id } = useParams();
  const canEdit = useCanEditCustomers();
  const close = useClosePanel(id);
  const { search } = useLocation();

  // Technicians can open the list but not the panel: a typed URL goes back to the list.
  if (!canEdit) return <Navigate to={`/customers${search}`} replace />;

  const title = id ? "Edit customer" : "New customer";

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      {" "}
      <SheetContent
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>Fields marked * are required.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          {id ? <EditCustomer id={id} onDone={close} /> : <CustomerForm onDone={close} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

type OnDone = (focus?: string) => void;

function EditCustomer({ id, onDone }: { id: string; onDone: OnDone }) {
  const customer = useCustomer(id);

  if (customer.isPending) {
    return (
      <div aria-busy="true" className="space-y-4">
        <span className="sr-only">Loading customer…</span>
        {[1, 2, 3, 4, 5].map((row) => (
          <Skeleton key={row} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (customer.isError) {
    const missing = customer.error instanceof ApiError && customer.error.status === 404;
    return (
      <div className="space-y-4">
        <FormAlert>
          {missing ? "This customer does not exist." : "The customer could not be loaded."}
        </FormAlert>
        {missing ? (
          <Button variant="outline" onClick={() => onDone()}>
            Back to customers
          </Button>
        ) : (
          <Button variant="outline" onClick={() => void customer.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  return <CustomerForm key={customer.data.id} customer={customer.data} onDone={onDone} />;
}

/** Reads every field as text. Empty optional fields are sent as "", which clears them on edit. */
const readForm = (form: HTMLFormElement): Record<string, string> => {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    orgNumber: text("orgNumber"),
    address: text("address"),
    contactEmail: text("contactEmail"),
    phone: text("phone"),
  };
};

function CustomerForm({ customer, onDone }: { customer?: Customer; onDone: OnDone }) {
  const create = useCreateCustomer();
  const update = useUpdateCustomer(customer?.id ?? "");
  const setArchived = useSetCustomerArchived(customer?.id ?? "");
  const save = customer ? update : create;
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors<CreateCustomerInput>>({});
  const [formError, setFormError] = useState<string>();

  const showErrors = (next: FieldErrors<CreateCustomerInput>) => {
    setErrors(next);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);

    const parsed = createCustomerInputSchema.safeParse(readForm(event.currentTarget));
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
        } else if (error instanceof ApiError && error.status === 404) {
          setFormError("This customer no longer exists.");
        } else {
          setFormError("The customer could not be saved. Please try again.");
        }
      },
    });
  };

  /** Archive closes the panel: the row leaves the list, so focus goes to "New customer". */
  const archiveOrRestore = (archived: boolean) => {
    setFormError(undefined);
    setArchived.mutate(archived, {
      onSuccess: () => onDone(archived ? 'a[href^="/customers/new"]' : undefined),
      onError: () =>
        setFormError(
          `The customer could not be ${archived ? "archived" : "restored"}. Please try again.`,
        ),
    });
  };

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      {customer?.archivedAt ? (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Archived on {formatDay(customer.archivedAt)}. It is hidden from lists and cannot get new
          work orders or machines. Restore it to use it again.
        </p>
      ) : null}

      <FormField
        id="name"
        name="name"
        label="Name *"
        required
        // The edit form mounts after the customer loads, when the panel already has focus.
        autoFocus
        maxLength={200}
        defaultValue={customer?.name}
        error={errors.name}
      />
      <FormField
        id="orgNumber"
        name="orgNumber"
        label="Org number"
        maxLength={20}
        defaultValue={customer?.orgNumber ?? ""}
        error={errors.orgNumber}
      />
      <FormField
        id="address"
        name="address"
        label="Address"
        maxLength={300}
        autoComplete="street-address"
        defaultValue={customer?.address ?? ""}
        error={errors.address}
      />
      <FormField
        id="contactEmail"
        name="contactEmail"
        type="email"
        label="Contact email"
        maxLength={254}
        autoComplete="email"
        defaultValue={customer?.contactEmail ?? ""}
        error={errors.contactEmail}
      />
      <FormField
        id="phone"
        name="phone"
        type="tel"
        label="Phone"
        maxLength={30}
        autoComplete="tel"
        defaultValue={customer?.phone ?? ""}
        error={errors.phone}
      />

      <div className="flex flex-wrap justify-between gap-2">
        {customer && !customer.archivedAt ? (
          <ArchiveButton
            name={customer.name}
            description="It is hidden from lists and cannot get new work orders or machines. Its work orders and machines are kept, and you can restore it at any time."
            pending={setArchived.isPending}
            onConfirm={() => archiveOrRestore(true)}
          />
        ) : customer ? (
          <Button
            type="button"
            variant="outline"
            disabled={setArchived.isPending}
            onClick={() => archiveOrRestore(false)}
          >
            <ArchiveRestore aria-hidden="true" />
            {setArchived.isPending ? "Restoring…" : "Restore"}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onDone()}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : customer ? "Save" : "Create customer"}
          </Button>
        </div>
      </div>
    </form>
  );
}
