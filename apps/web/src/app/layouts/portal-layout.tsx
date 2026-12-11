import type { MeResponse } from "@fieldops/shared";
import { Suspense } from "react";
import { NavLink } from "react-router";
import { DemoBar } from "@/features/demo/demo-bar";
import { cn } from "@/lib/utils";
import { Brand } from "@/shared/ui/brand";
import { PageLoading } from "@/shared/ui/page";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { navForRole } from "../navigation";
import { SkipLink } from "./skip-link";
import { UserMenu } from "./user-menu";
import { PageOutlet } from "../page-outlet";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "-mb-px inline-flex border-b-2 px-1 py-3 text-sm font-medium whitespace-nowrap outline-none",
    "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
    // The bar and the weight mark the active tab, not colour alone.
    isActive
      ? "border-primary font-semibold text-foreground"
      : "border-transparent text-muted-foreground",
  );

/** Layout for the customer portal: a top bar instead of the staff sidebar (docs/design/portal.svg). */
export function PortalLayout({ me }: { me: MeResponse }) {
  return (
    <div className="min-h-svh bg-background">
      <SkipLink />
      <DemoBar me={me} />
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 pt-3 md:pt-0">
          <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
            <Brand />
            <span className="truncate border-l pl-3 text-sm text-muted-foreground">
              {me.organization.name}
            </span>
          </div>
          <nav
            aria-label="Main"
            className="order-last w-full overflow-x-auto overflow-y-hidden md:order-none md:w-auto md:flex-1"
          >
            <ul className="flex gap-6">
              {navForRole(me.role).map(({ to, label }) => (
                <li key={to}>
                  <NavLink to={to} end className={tabClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <UserMenu me={me} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 outline-none">
        <Suspense fallback={<PageLoading />}>
          <PageOutlet />
        </Suspense>
      </main>
    </div>
  );
}
