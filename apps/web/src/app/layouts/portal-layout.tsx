import type { MeResponse } from "@fieldops/shared";
import { Suspense } from "react";
import { NavLink, Outlet } from "react-router";
import { DemoBar } from "@/features/demo/demo-bar";
import { cn } from "@/lib/utils";
import { PageLoading } from "@/shared/ui/page";
import { navForRole } from "../navigation";
import { SkipLink } from "./skip-link";
import { UserMenu } from "./user-menu";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap outline-none",
    "hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
    // Underline marks the active tab in addition to the background.
    isActive ? "bg-muted font-semibold underline underline-offset-8" : "text-muted-foreground",
  );

/** Layout for the customer portal: a top bar instead of the staff sidebar (docs/design/portal.svg). */
export function PortalLayout({ me }: { me: MeResponse }) {
  return (
    <div className="min-h-svh bg-background">
      <SkipLink />
      <DemoBar me={me} />
      <header className="border-b bg-sidebar">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <span className="font-semibold">FieldOps</span>
            <span className="ml-2 truncate text-sm text-muted-foreground">
              {me.organization.name}
            </span>
          </div>
          <UserMenu me={me} />
          <nav
            aria-label="Main"
            className="order-last w-full overflow-x-auto md:order-none md:w-auto"
          >
            <ul className="flex gap-1">
              {navForRole(me.role).map(({ to, label }) => (
                <li key={to}>
                  <NavLink to={to} end className={tabClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 outline-none">
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
