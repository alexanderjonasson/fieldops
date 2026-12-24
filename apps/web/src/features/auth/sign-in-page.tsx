import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import type { DemoRole } from "@fieldops/shared";
import { Loader2 } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { demoFailureMessage, useStartDemo } from "@/features/demo/demo-api";
import { meQueryOptions } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { FormField } from "@/shared/ui/form-field";
import { signIn, SignInError } from "./auth-api";
import { focusFirstError, toFieldErrors, type FieldErrors } from "./field-errors";
import { FormAlert } from "./form-alert";
import { redirectTarget } from "./redirect-target";

// Better Auth's request body, not part of our /api/v1 contract.
const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
type SignInValues = z.infer<typeof signInSchema>;

/** Signed in, but /me answers 401: the account is not a member of any organization. */
const hasNoOrganization = (error: unknown) => error instanceof ApiError && error.status === 401;

const failureMessage = (error: unknown) => {
  if (hasNoOrganization(error)) {
    return "This account does not belong to a company. Ask for an invitation and open its link.";
  }
  if (error instanceof SignInError && error.status === 401) {
    // Same message for an unknown email and a wrong password, so the form does not reveal
    // which addresses have an account.
    return "Email or password is incorrect.";
  }
  if (error instanceof SignInError && error.status === 429) {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  return "Could not sign in. Please try again.";
};

export function SignInPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  // The accept page passes the invited email, so the user does not have to type it again.
  const { state } = useLocation() as { state: { email?: unknown } | null };
  const invitedEmail = typeof state?.email === "string" ? state.email : undefined;
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<SignInValues>>({});

  const mutation = useMutation({
    mutationFn: async (values: SignInValues) => {
      await signIn(values);
      // AuthLayout redirects as soon as the session is in the cache.
      await queryClient.fetchQuery(meQueryOptions);
    },
    onError: (error) => {
      // Back to the invitation, which can be accepted without an organization.
      const target = redirectTarget(search);
      if (hasNoOrganization(error) && target?.startsWith("/invite/")) {
        void navigate(target, { replace: true, state: { signedIn: true } });
      }
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = signInSchema.safeParse({
      email: data.get("email"),
      password: data.get("password"),
    });
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      // The inputs are always rendered, so aria-invalid is set on the next paint.
      requestAnimationFrame(() => focusFirstError(formRef.current));
      return;
    }
    setFieldErrors({});
    mutation.mutate(parsed.data);
  };

  const signUpLink = search.size > 0 ? `/sign-up?${search.toString()}` : "/sign-up";

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Sign in</h1>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="grid gap-4">
        {mutation.isError ? <FormAlert>{failureMessage(mutation.error)}</FormAlert> : null}
        <FormField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          defaultValue={invitedEmail}
          error={fieldErrors.email}
        />
        <FormField
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          error={fieldErrors.password}
        />
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <DemoPicker />
      <p className="mt-6 text-sm text-muted-foreground">
        New to FieldOps?{" "}
        <Link to={signUpLink} className="font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </>
  );
}

const demoRoles: [DemoRole, string][] = [
  ["dispatcher", "Dispatcher"],
  ["technician", "Technician"],
  ["customer", "Customer"],
];

/** One click back into the demo, for visitors who signed out of it or never had an account. */
function DemoPicker() {
  const demo = useStartDemo();
  return (
    <section aria-labelledby="demo-heading" className="mt-8 border-t pt-6">
      <h2 id="demo-heading" className="text-sm font-medium">
        Or open the demo as
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A new company with sample orders, no account needed.
      </p>
      {demo.isError ? (
        <div className="mt-3">
          <FormAlert>{demoFailureMessage(demo.error)}</FormAlert>
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {demoRoles.map(([role, label]) => (
          <Button
            key={role}
            variant="outline"
            disabled={demo.isPending}
            onClick={() => demo.mutate(role)}
          >
            {demo.isPending && demo.variables === role ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : null}
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
