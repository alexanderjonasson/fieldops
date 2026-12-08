import { signUpInputSchema, type SignUpInput } from "@fieldops/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { meQueryOptions } from "@/features/session/use-me";
import { apiClient } from "@/shared/api/api-client";
import { ApiError } from "@/shared/api/api-error";
import { FormField } from "@/shared/ui/form-field";
import { focusFirstError, toFieldErrors, type FieldErrors } from "./field-errors";
import { FormAlert } from "./form-alert";

export function SignUpPage() {
  const queryClient = useQueryClient();
  const [search] = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<SignUpInput>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const showFieldErrors = (errors: FieldErrors<SignUpInput>) => {
    setFieldErrors(errors);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const mutation = useMutation({
    mutationFn: async (input: SignUpInput) => {
      // The API signs the new owner in and sets the session cookie.
      await apiClient("/sign-up", { method: "POST", body: input });
      await queryClient.fetchQuery(meQueryOptions);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fieldErrors.length > 0) {
        showFieldErrors(toFieldErrors(error.fieldErrors));
      } else if (error instanceof ApiError && error.code === "RATE_LIMITED") {
        setFormError("Too many sign-ups from this network. Please try again in an hour.");
      } else {
        setFormError("Could not create your account. Please try again.");
      }
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const data = new FormData(event.currentTarget);
    const parsed = signUpInputSchema.safeParse(Object.fromEntries(data));
    if (!parsed.success) {
      showFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    mutation.mutate(parsed.data);
  };

  const signInLink = search.size > 0 ? `/sign-in?${search.toString()}` : "/sign-in";

  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">Create an account</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        You become the owner of a new organization and can invite your team later.
      </p>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="grid gap-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <FormField
          id="name"
          name="name"
          label="Your name"
          autoComplete="name"
          error={fieldErrors.name}
        />
        <FormField
          id="organizationName"
          name="organizationName"
          label="Company name"
          autoComplete="organization"
          error={fieldErrors.organizationName}
        />
        <FormField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          error={fieldErrors.email}
        />
        <FormField
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={fieldErrors.password}
        />
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link to={signInLink} className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}
