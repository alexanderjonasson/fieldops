import type { CreateServiceRequestInput, PortalOrder } from "@fieldops/shared";
import { createServiceRequestInputSchema, maxPhotos } from "@fieldops/shared";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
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
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { ApiError } from "@/shared/api/api-error";
import { focusAfterClose } from "@/shared/ui/focus-after-close";
import { FormField } from "@/shared/ui/form-field";
import { uploadPhotos } from "@/features/photos/api";
import { usePortalMachineOptions, useServiceRequest } from "./api";
import { requestLink } from "./request-link";

/** What My orders shows after a request was sent: the new order's number. */
export type RequestSentState = { sent: string };

/**
 * /portal/request: "Request service" over My machines (docs/design/portal.svg). ?machine= comes
 * from a machine card and preselects it. Cancel returns focus to the link that opened the panel;
 * sending opens My orders, where the new order is first.
 */
export function ServiceRequestSheet() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const machineId = searchParams.get("machine") ?? "";

  const close = () => {
    void navigate("/portal");
    focusAfterClose(`a[href="${CSS.escape(requestLink(machineId || undefined))}"]`);
  };

  const onSent = (order: PortalOrder) => {
    const state: RequestSentState = { sent: order.number };
    void navigate("/portal/orders", { state });
  };

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>Request service</SheetTitle>
          <SheetDescription>
            Your service company gets the request and plans a visit.
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          <RequestForm machineId={machineId} onSent={onSent} onCancel={close} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

const readForm = (form: HTMLFormElement) => {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return { machineId: text("machineId"), title: text("title"), description: text("description") };
};

function RequestForm({
  machineId,
  onSent,
  onCancel,
}: {
  machineId: string;
  onSent: (order: PortalOrder) => void;
  onCancel: () => void;
}) {
  const machines = usePortalMachineOptions();
  const request = useServiceRequest();
  const formRef = useRef<HTMLFormElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [sendingPhotos, setSendingPhotos] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<CreateServiceRequestInput>>({});
  const [formError, setFormError] = useState<string>();
  // A card's machine is preselected only if it is one of the customer's active machines.
  const preselected = machines.data?.some((machine) => machine.id === machineId) ? machineId : "";

  const showErrors = (next: FieldErrors<CreateServiceRequestInput>) => {
    setErrors(next);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    const input = readForm(event.currentTarget);
    const parsed = createServiceRequestInputSchema.safeParse(input);
    if (!parsed.success || !input.machineId) {
      const issues = parsed.success ? [] : parsed.error.issues;
      showErrors({
        ...toFieldErrors<CreateServiceRequestInput>(issues),
        ...(input.machineId ? {} : { machineId: "Choose a machine" }),
      });
      return;
    }
    setErrors({});
    const photos = Array.from(photoInput.current?.files ?? []).slice(0, maxPhotos);
    request.mutate(parsed.data, {
      onSuccess: (order) => {
        setSendingPhotos(photos.length > 0);
        // shortcut: a photo that fails to upload is skipped, the customer can add it on the order page
        void uploadPhotos(`/portal/orders/${order.id}/photos`, photos)
          .catch(() => undefined)
          .finally(() => onSent(order));
      },
      onError: (error) => {
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          showErrors(toFieldErrors(error.fieldErrors));
        } else {
          setFormError("The request could not be sent. Please try again.");
        }
      },
    });
  };

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Field name="machineId" label="Machine" error={errors.machineId}>
        <NativeSelect
          id="machineId"
          name="machineId"
          className="w-full"
          defaultValue={preselected}
          // Remount when the options arrive, so the preselected machine shows.
          key={machines.isSuccess ? "loaded" : "loading"}
          disabled={!machines.isSuccess}
          aria-invalid={errors.machineId ? true : undefined}
          aria-describedby={errors.machineId ? "machineId-error" : undefined}
        >
          <NativeSelectOption value="" disabled>
            {machines.isPending
              ? "Loading machines…"
              : machines.isError
                ? "Machines could not be loaded"
                : "Choose a machine"}
          </NativeSelectOption>
          {machines.data?.map((machine) => (
            <NativeSelectOption key={machine.id} value={machine.id}>
              {machine.model ? `${machine.name} (${machine.model})` : machine.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      <FormField
        id="title"
        name="title"
        label="What is wrong?"
        maxLength={200}
        autoFocus
        hint="A short title, e.g. Door does not close"
        error={errors.title}
      />

      <Field name="description" label="Details" error={errors.description}>
        <Textarea
          id="description"
          name="description"
          rows={5}
          maxLength={5000}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? "description-error" : "description-hint"}
        />
        {errors.description ? null : (
          <p id="description-hint" className="text-sm text-muted-foreground">
            Optional: error codes, when it started, what you have tried.
          </p>
        )}
      </Field>

      <div className="grid gap-2">
        <Label htmlFor="photos">Photos (optional)</Label>
        <input
          ref={photoInput}
          id="photos"
          type="file"
          accept="image/*"
          multiple
          aria-describedby="photos-hint"
          className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        <p id="photos-hint" className="text-sm text-muted-foreground">
          A photo of the fault or the error message helps the technician bring the right parts.
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={request.isPending || sendingPhotos}>
          {sendingPhotos ? "Uploading photos…" : request.isPending ? "Sending…" : "Send request"}
        </Button>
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
