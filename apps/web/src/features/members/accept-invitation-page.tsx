import type { InvitationPreview, InvitationSignUpInput, MeResponse } from "@fieldops/shared";
import { invitationSignUpInputSchema } from "@fieldops/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { roleLabel, startPathForRole } from "@/app/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { signOut } from "@/features/auth/auth-api";
import type { FieldErrors } from "@/features/auth/field-errors";
import { focusFirstError, toFieldErrors } from "@/features/auth/field-errors";
import { FormAlert } from "@/features/auth/form-alert";
import { signInPath } from "@/features/auth/redirect-target";
import { meQueryKey, useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { FormField } from "@/shared/ui/form-field";
import { useAcceptInvitation, useInvitationPreview, useInvitationSignUp } from "./api";

/** Public, like sign-in, but it does not send a signed-in user away: they may be joining. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <p className="text-lg font-semibold tracking-tight">FieldOps</p>
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        {children}
      </div>
    </main>
  );
}

const unavailableTitle = {
  expired: "This invitation has expired",
  accepted: "This invitation has already been used",
  canceled: "This invitation was revoked",
} as const;

/**
 * /invite/:id (docs/design/members.svg): "Join Org as Technician". Someone new signs up here;
 * someone with an account signs in first and comes back. Expired or used links say so.
 */
export function AcceptInvitationPage() {
  const { id = "" } = useParams();
  const preview = useInvitationPreview(id);

  if (preview.isPending) {
    return (
      <Frame>
        <div aria-busy="true" className="space-y-4">
          <span className="sr-only">Loading invitation…</span>
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </Frame>
    );
  }

  if (preview.isError) {
    const notFound = preview.error instanceof ApiError && preview.error.status === 404;
    return (
      <Frame>
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">
          {notFound ? "Invitation not found" : "Could not load the invitation"}
        </h1>
        {notFound ? (
          <p className="text-sm text-muted-foreground">
            Check that you copied the whole link, or ask for a new invitation.
          </p>
        ) : (
          <Button variant="outline" onClick={() => void preview.refetch()}>
            Try again
          </Button>
        )}
      </Frame>
    );
  }

  const invitation = preview.data;
  if (invitation.status !== "pending") {
    return (
      <Frame>
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">
          {unavailableTitle[invitation.status]}
        </h1>
        <p className="text-sm text-muted-foreground">
          Ask {invitation.organizationName} for a new invitation.
        </p>
      </Frame>
    );
  }

  return (
    <Frame>
      <h1 className="text-2xl font-semibold tracking-tight">Join {invitation.organizationName}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        as {roleLabel[invitation.role]}
        {invitation.customerName ? ` for ${invitation.customerName}` : ""}
      </p>
      <Join invitation={invitation} onUnavailable={() => void preview.refetch()} />
    </Frame>
  );
}

/** Signed in → Join. Signed out → sign up (or sign in and come back). */
function Join({
  invitation,
  onUnavailable,
}: {
  invitation: InvitationPreview;
  onUnavailable: () => void;
}) {
  const me = useMe();
  const navigate = useNavigate();
  const goIn = (joined: MeResponse) =>
    void navigate(startPathForRole(joined.role), { replace: true });

  if (me.isPending) return <Skeleton className="h-10 w-full" />;
  if (me.data) {
    return me.data.user.email.toLowerCase() === invitation.email.toLowerCase() ? (
      <AcceptAsMe invitation={invitation} onJoined={goIn} onUnavailable={onUnavailable} />
    ) : (
      <WrongAccount signedInAs={me.data.user.email} invitation={invitation} />
    );
  }
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  if (!signedOut) {
    return (
      <Button variant="outline" onClick={() => void me.refetch()}>
        Try again
      </Button>
    );
  }
  return <SignUpAndJoin invitation={invitation} onJoined={goIn} onUnavailable={onUnavailable} />;
}

/** 410: it expired or was used meanwhile. Show the preview's message instead. */
const isUnavailable = (error: unknown) =>
  error instanceof ApiError && error.code === "INVITATION_UNAVAILABLE";

function AcceptAsMe({
  invitation,
  onJoined,
  onUnavailable,
}: {
  invitation: InvitationPreview;
  onJoined: (me: MeResponse) => void;
  onUnavailable: () => void;
}) {
  const accept = useAcceptInvitation(invitation.id, onJoined);

  return (
    <div className="grid gap-4">
      {accept.isError ? (
        <FormAlert>The invitation could not be accepted. Please try again.</FormAlert>
      ) : null}
      <p className="text-sm">
        You are signed in as <span className="font-medium break-all">{invitation.email}</span>.
      </p>
      <Button
        disabled={accept.isPending}
        onClick={() =>
          accept.mutate(undefined, {
            onError: (error) => isUnavailable(error) && onUnavailable(),
          })
        }
      >
        {accept.isPending ? "Joining…" : `Join ${invitation.organizationName}`}
      </Button>
    </div>
  );
}

function WrongAccount({
  signedInAs,
  invitation,
}: {
  signedInAs: string;
  invitation: InvitationPreview;
}) {
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

  const onSignOut = async () => {
    setSigningOut(true);
    await signOut();
    // Signed out: /me answers 401, and the sign-up form shows.
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "invites" });
    await queryClient.invalidateQueries({ queryKey: meQueryKey });
    setSigningOut(false);
  };

  return (
    <div className="grid gap-4">
      <FormAlert>
        This invitation is for {invitation.email}, but you are signed in as {signedInAs}.
      </FormAlert>
      <Button variant="outline" disabled={signingOut} onClick={() => void onSignOut()}>
        {signingOut ? "Signing out…" : "Sign out and continue"}
      </Button>
    </div>
  );
}

const readSignUp = (form: HTMLFormElement) => {
  const data = new FormData(form);
  return { name: data.get("name"), password: data.get("password") };
};

function SignUpAndJoin({
  invitation,
  onJoined,
  onUnavailable,
}: {
  invitation: InvitationPreview;
  onJoined: (me: MeResponse) => void;
  onUnavailable: () => void;
}) {
  const signUp = useInvitationSignUp(invitation.id, onJoined);
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors<InvitationSignUpInput>>({});
  const [formError, setFormError] = useState<ReactNode>();
  const signIn = signInPath(`/invite/${invitation.id}`);

  const showErrors = (next: FieldErrors<InvitationSignUpInput>) => {
    setErrors(next);
    requestAnimationFrame(() => focusFirstError(formRef.current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    const parsed = invitationSignUpInputSchema.safeParse(readSignUp(event.currentTarget));
    if (!parsed.success) {
      showErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    signUp.mutate(parsed.data, {
      onError: (error) => {
        if (isUnavailable(error)) return onUnavailable();
        const fieldErrors = error instanceof ApiError ? error.fieldErrors : [];
        if (fieldErrors.some((fieldError) => fieldError.path === "email")) {
          setFormError(
            <>
              {invitation.email} already has an account.{" "}
              <Link
                to={signIn}
                state={{ email: invitation.email }}
                className="font-medium underline underline-offset-4"
              >
                Sign in to accept
              </Link>
              .
            </>,
          );
        } else if (fieldErrors.length > 0) {
          showErrors(toFieldErrors(fieldErrors));
        } else if (error instanceof ApiError && error.status === 429) {
          setFormError("Too many sign-ups from this network. Please try again in an hour.");
        } else {
          setFormError("Could not create your account. Please try again.");
        }
      },
    });
  };

  return (
    <>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="grid gap-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <div className="grid gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            readOnly
            value={invitation.email}
            aria-describedby="email-hint"
          />
          <p id="email-hint" className="text-sm text-muted-foreground">
            The invitation is for this address.
          </p>
        </div>
        <FormField
          id="name"
          name="name"
          label="Your name"
          autoComplete="name"
          maxLength={100}
          error={errors.name}
        />
        <FormField
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters"
          error={errors.password}
        />
        <Button type="submit" disabled={signUp.isPending}>
          {signUp.isPending ? "Joining…" : "Create account and join"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          to={signIn}
          state={{ email: invitation.email }}
          className="font-medium text-foreground underline underline-offset-4"
        >
          Sign in to accept
        </Link>
      </p>
    </>
  );
}
