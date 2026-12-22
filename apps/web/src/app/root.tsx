import type { Role } from "@fieldops/shared";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { signInPath } from "@/features/auth/redirect-target";
import { LandingPage } from "@/features/demo/landing-page";
import { useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { FullPageMessage, PageHeader } from "@/shared/ui/page";
import { usePreviousPageTracker } from "@/shared/ui/previous-page";
import { startPathForRole } from "./navigation";
import { AppScrollRestoration } from "./page-outlet";

// The signed-in app is its own chunk, so the sign-in page stays small (FO-061).
const StaffLayout = lazy(() =>
  import("./layouts/staff-layout").then((m) => ({ default: m.StaffLayout })),
);
const PortalLayout = lazy(() =>
  import("./layouts/portal-layout").then((m) => ({ default: m.PortalLayout })),
);

const appLoading = (
  <div className="min-h-svh md:grid md:grid-cols-[15rem_1fr]" aria-busy="true">
    <div className="hidden border-r bg-sidebar md:block" />
    <div className="space-y-4 p-8">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-4 w-full max-w-md" />
    </div>
  </div>
);

// The free API host sleeps, and /me then takes up to a minute. A visitor who never signed in on
// this browser gets the landing page meanwhile; anyone else would see it flash by.
const signedInBeforeKey = "signed-in-before";
const signedInBefore = () => {
  try {
    return localStorage.getItem(signedInBeforeKey) !== null;
  } catch {
    return false; // Storage blocked.
  }
};
const rememberSignedIn = (signedIn: boolean) => {
  try {
    if (signedIn) localStorage.setItem(signedInBeforeKey, "1");
    else localStorage.removeItem(signedInBeforeKey);
  } catch {
    // Storage blocked: the landing page shows until /me answers.
  }
};

/**
 * Loads the session, then picks the layout for the user's role. Signed out: the landing page at /,
 * sign-in everywhere else.
 */
export function Root() {
  const me = useMe();
  const location = useLocation();
  usePreviousPageTracker();

  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (me.isSuccess) rememberSignedIn(true);
    else if (signedOut) rememberSignedIn(false);
  }, [me.isSuccess, signedOut]);

  if (me.isPending) {
    return location.pathname === "/" && !signedInBefore() ? <LandingPage /> : appLoading;
  }

  if (me.isError) {
    if (signedOut) {
      if (location.pathname === "/") return <LandingPage />;
      return <Navigate to={signInPath(location.pathname + location.search)} replace />;
    }
    return (
      <FullPageMessage title="Something went wrong">
        <p className="text-muted-foreground">We could not load your account. Please try again.</p>
        <Button onClick={() => void me.refetch()}>Try again</Button>
      </FullPageMessage>
    );
  }

  return (
    <Suspense fallback={appLoading}>
      <AppScrollRestoration />
      {me.data.role === "customer" ? <PortalLayout me={me.data} /> : <StaffLayout me={me.data} />}
    </Suspense>
  );
}

/** "/" sends each role to its own start page. */
export function StartRedirect() {
  const { data } = useMe();
  return data ? <Navigate to={startPathForRole(data.role)} replace /> : null;
}

/**
 * Shows the page only to the given roles. Others get "Page not found", like the API's
 * 404 for out-of-scope resources (ADR-008). The API is still the real guard.
 *
 * In a demo organization the visitor switches roles, and Back then leads to the previous
 * role's pages: there they go to the start page of the role they have now (FO-077).
 */
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const { data } = useMe();
  if (!data) return null;
  if (roles.includes(data.role)) return children;
  return data.organization.isDemo ? (
    <Navigate to={startPathForRole(data.role)} replace />
  ) : (
    <NotFound />
  );
}

export function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <p className="text-muted-foreground">
        This page does not exist, or you do not have access to it.
      </p>
    </>
  );
}
