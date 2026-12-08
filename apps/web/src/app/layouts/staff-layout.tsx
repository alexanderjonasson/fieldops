import type { MeResponse } from "@fieldops/shared";
import { Menu } from "lucide-react";
import { Suspense, useState } from "react";
import { Outlet } from "react-router";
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
import { PageLoading } from "@/shared/ui/page";
import { navForRole } from "../navigation";
import { NavLinks } from "./nav-links";
import { SkipLink } from "./skip-link";
import { UserMenu } from "./user-menu";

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
      <aside className="hidden border-r bg-sidebar md:flex md:h-svh md:flex-col md:sticky md:top-0">
        <div className="px-5 py-5 text-lg font-semibold">FieldOps</div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3">
          <NavLinks items={items} />
        </nav>
        <div className="border-t p-3">
          <p className="truncate px-3 pb-1 text-xs text-muted-foreground">{me.organization.name}</p>
          <UserMenu me={me} />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-3 py-2 md:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-sidebar p-0">
            <SheetHeader className="px-5 py-5">
              <SheetTitle>FieldOps</SheetTitle>
              <SheetDescription className="truncate">{me.organization.name}</SheetDescription>
            </SheetHeader>
            <nav aria-label="Main" className="px-3">
              <NavLinks items={items} onNavigate={() => setMenuOpen(false)} />
            </nav>
          </SheetContent>
        </Sheet>
        <span className="flex-1 truncate font-semibold">FieldOps</span>
        <UserMenu me={me} />
      </header>

      <div className="min-w-0">
        <DemoBar me={me} />
        <main id="main" tabIndex={-1} className="min-w-0 px-4 py-6 outline-none md:px-8">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
