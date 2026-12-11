import { Link, Navigate, Outlet, useSearchParams } from "react-router";
import { startPathForRole } from "@/app/navigation";
import { useMe } from "@/features/session/use-me";
import { Brand } from "@/shared/ui/brand";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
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
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Brand />
        </Link>
        <ThemeToggle />
      </header>
      <main id="main" className="flex flex-1 justify-center px-4 pt-10 pb-16 sm:pt-16">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
