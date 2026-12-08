import type { CreateInvitationInput, Invitation, Role } from "@fieldops/shared";
import { createInvitationInputSchema, roleSchema } from "@fieldops/shared";
import { Copy } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { roleLabel } from "@/app/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { formatDay } from "@/features/machines/format";
import { useMe } from "@/features/session/use-me";
import { useCustomerOptions } from "@/features/work-orders/api";
import { ApiError } from "@/shared/api/api-error";
import { focusAfterClose } from "@/shared/ui/focus-after-close";
import { FormField } from "@/shared/ui/form-field";
import { invitationLink, useCreateInvitation } from "./api";
import { useCopy } from "./use-copy";

/**
 * Back to the members page, with focus on the visible "Invite" link that opened the panel. The
 * panel is a route, so focus waits until the sheet has unmounted (see focusAfterClose).
 */
const useClosePanel = () => {
  const navigate = useNavigate();
  return () => {
    void navigate("/members");
    focusAfterClose('a[href="/members/invite"]');
  };
};

/**
 * /members/invite: create an invitation link (no email is sent in v1). Once created, the panel
 * shows the link to copy instead of the form.
 */
export function InviteSheet() {
  const close = useClosePanel();
  const [created, setCreated] = useState<Invitation>();

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>Invite member</SheetTitle>
          <SheetDescription>
            {created
              ? "Send the link yourself, for example by email or chat."
              : "Creates a link to send. No email is sent."}
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          {created ? (
            <CreatedLink invitation={created} onDone={close} />
          ) : (
            <InviteForm onCreated={setCreated} onCancel={close} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Only owners invite owners; admins can invite every other role. */
const invitableRoles = (role: Role | undefined) =>
  roleSchema.options.filter((option) => option !== "owner" || role === "owner");

const readForm = (form: HTMLFormElement) => {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    email: text("email"),
    role: text("role"),
    customerId: text("customerId") || undefined,
  };
};

function InviteForm({
  onCreated,
  onCancel,
}: {
  onCreated: (invitation: Invitation) => void;
  onCancel: () => void;
}) {
  const me = useMe();
  const customers = useCustomerOptions();
  const create = useCreateInvitation();
  const formRef = useRef<HTMLFormElement>(null);
  const [role, setRole] = useState<string>("technician");
  const [errors, setErrors] = useState<FieldErrors<CreateInvitationInput>>({});
  const [formError, setFormError] = useState<string>();

  const showErrors = (next: FieldErrors<CreateInvitationInput>) => {
    setErrors(next);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    const parsed = createInvitationInputSchema.safeParse(readForm(event.currentTarget));
    if (!parsed.success) {
      showErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: onCreated,
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          showErrors(toFieldErrors(error.fieldErrors));
        } else {
          setFormError("The invitation could not be created. Please try again.");
        }
      },
    });
  };

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <FormField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="off"
        autoFocus
        maxLength={254}
        placeholder="name@company.se"
        error={errors.email}
      />

      <Field name="role" label="Role" error={errors.role}>
        <NativeSelect
          id="role"
          name="role"
          className="w-full"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          aria-invalid={errors.role ? true : undefined}
          aria-describedby={errors.role ? "role-error" : undefined}
        >
          {invitableRoles(me.data?.role).map((option) => (
            <NativeSelectOption key={option} value={option}>
              {roleLabel[option]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      {role === "customer" ? (
        <Field name="customerId" label="Customer" error={errors.customerId}>
          <NativeSelect
            id="customerId"
            name="customerId"
            className="w-full"
            defaultValue=""
            // Remount when the options arrive, so the placeholder stays selected.
            key={customers.isSuccess ? "loaded" : "loading"}
            disabled={!customers.isSuccess}
            aria-invalid={errors.customerId ? true : undefined}
            aria-describedby={["customerId-hint", errors.customerId ? "customerId-error" : ""]
              .filter(Boolean)
              .join(" ")}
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
          <p id="customerId-hint" className="text-sm text-muted-foreground">
            {customers.isError
              ? "Customers could not be loaded."
              : "They will only see this customer's machines and orders."}
          </p>
        </Field>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Creating…" : "Create link"}
        </Button>
      </div>
    </form>
  );
}

function CreatedLink({ invitation, onDone }: { invitation: Invitation; onDone: () => void }) {
  const copy = useCopy();
  const link = invitationLink(invitation.id);

  return (
    <div className="space-y-5">
      <p className="text-sm">
        Invitation for <span className="font-medium break-all">{invitation.email}</span> as{" "}
        {roleLabel[invitation.role]}
        {invitation.customer ? ` at ${invitation.customer.name}` : ""}. The link works until{" "}
        {formatDay(invitation.expiresAt)}.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="invitation-link">Invitation link</Label>
        <Input
          id="invitation-link"
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
        />
        {/* Announced: the button text alone changes silently. */}
        <p role="status" className="text-sm text-muted-foreground">
          {copy.failed ? "Copying is not allowed here. Select the link and copy it yourself." : ""}
          <span className="sr-only">{copy.copied ? "Link copied" : ""}</span>
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Done
        </Button>
        {/* The form is gone: focus moves here, the next thing to do. */}
        <Button type="button" autoFocus onClick={() => void copy.copy(link)}>
          <Copy aria-hidden="true" />
          {copy.copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </div>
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
