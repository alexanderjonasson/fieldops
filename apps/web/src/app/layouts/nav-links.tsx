import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import type { NavItem } from "../navigation";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium outline-none transition-colors",
    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
    // Active state is shown with weight and a bar, not only background colour.
    isActive
      ? "border-l-4 border-sidebar-primary bg-sidebar-accent pl-2 font-semibold text-sidebar-accent-foreground"
      : "text-sidebar-foreground",
  );

/** Vertical nav list. NavLink sets aria-current="page" on the active link. */
export function NavLinks({
  items,
  onNavigate,
}: {
  items: readonly NavItem[];
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink to={to} end className={linkClass} onClick={onNavigate}>
            <Icon className="size-4 shrink-0 opacity-90" aria-hidden="true" />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
