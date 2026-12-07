import { Navigate, Outlet, useSearchParams } from "react-router";
import { startPathForRole } from "@/app/navigation";
import { useMe } from "@/features/session/use-me";
import { redirectTarget } from "./redirect-target";

/**
 * Frame for the public sign-in and sign-up pages. Once a session exists (already signed in, or
 * just signed in on this page) it sends the user on: to `?redirect=` or their start page.
 */
export function AuthLayout() {
  const me = useMe();
  const [search] = useSearchParams();

  if (me.data) {
    return <Navigate to={redirectTarget(search) ?? startPathForRole(me.data.role)} replace />;
  }

  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <p className="text-lg font-semibold tracking-tight">FieldOps</p>
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <Outlet />
      </div>
    </main>
  );
}
