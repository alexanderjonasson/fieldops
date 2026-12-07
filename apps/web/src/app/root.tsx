import type { Role } from "@fieldops/shared";
import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { FullPageMessage, PageHeader } from "@/shared/ui/page";
import { PortalLayout } from "./layouts/portal-layout";
import { StaffLayout } from "./layouts/staff-layout";
import { startPathForRole } from "./navigation";

/** Loads the session, then picks the layout for the user's role. */
export function Root() {
  const me = useMe();

  if (me.isPending) {
    return (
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
  }

  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      // shortcut: plain message until the sign-in page and redirect land in FO-012
      return (
        <FullPageMessage title="You are signed out">
          <p className="text-muted-foreground">The sign-in page is built in FO-012.</p>
        </FullPageMessage>
      );
    }
    return (
      <FullPageMessage title="Something went wrong">
        <p className="text-muted-foreground">We could not load your account. Please try again.</p>
        <Button onClick={() => void me.refetch()}>Try again</Button>
      </FullPageMessage>
    );
  }

  return me.data.role === "customer" ? <PortalLayout me={me.data} /> : <StaffLayout me={me.data} />;
}

/** "/" sends each role to its own start page. */
export function StartRedirect() {
  const { data } = useMe();
  return data ? <Navigate to={startPathForRole(data.role)} replace /> : null;
}

/**
 * Shows the page only to the given roles. Others get "Page not found", like the API's
 * 404 for out-of-scope resources (ADR-008). The API is still the real guard.
 */
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const { data } = useMe();
  if (!data) return null;
  return roles.includes(data.role) ? children : <NotFound />;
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
