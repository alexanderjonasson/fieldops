import type { MeResponse } from "@fieldops/shared";
import { Menu } from "lucide-react";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { DemoBar } from "@/features/demo/demo-bar";
import { Brand } from "@/shared/ui/brand";
import { PageLoading } from "@/shared/ui/page";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { navForRole } from "../navigation";
import { NavLinks } from "./nav-links";
import { SkipLink } from "./skip-link";
import { UserMenu } from "./user-menu";
import { PageOutlet } from "../page-outlet";

/**
 * Layout for staff roles (owner, admin, dispatcher, technician): sidebar from 768 px,
 * top bar with a slide-in menu below that. See docs/design/*.svg.
 */
export function StaffLayout({ me }: { me: MeResponse }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const items = navForRole(me.role);

  return (
    <div className="min-h-svh bg-background md:grid md:grid-cols-[15rem_1fr]">
      <SkipLink />

      {/* Desktop sidebar */}
      <aside className="hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-svh md:flex-col">
        <div className="px-5 pt-5 pb-1 text-foreground">
          <Brand className="text-lg" />
        </div>
        <p className="truncate px-5 pt-1 pb-5 text-xs text-sidebar-foreground/70">
          {me.organization.name}
        </p>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3">
          <NavLinks items={items} />
        </nav>
        <div className="flex items-center gap-1 border-t border-sidebar-border p-3">
          <UserMenu me={me} className="min-w-0 flex-1" onDark />
          <ThemeToggle className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-10 flex items-center gap-1 border-b border-sidebar-border bg-sidebar px-3 py-2 text-sidebar-foreground md:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open menu"
              className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
          >
            <SheetHeader className="px-5 py-5">
              <SheetTitle className="text-foreground">
                <Brand />
              </SheetTitle>
              <SheetDescription className="truncate text-sidebar-foreground/70">
                {me.organization.name}
              </SheetDescription>
            </SheetHeader>
            <nav aria-label="Main" className="px-3">
              <NavLinks items={items} onNavigate={() => setMenuOpen(false)} />
            </nav>
          </SheetContent>
        </Sheet>
        <span className="flex-1 truncate text-foreground">
          <Brand />
        </span>
        <ThemeToggle className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
        <UserMenu me={me} onDark compact />
      </header>

      <div className="min-w-0">
        <DemoBar me={me} />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 outline-none md:px-8 md:py-8"
        >
          <Suspense fallback={<PageLoading />}>
            <PageOutlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
