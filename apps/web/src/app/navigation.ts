import type { Role } from "@fieldops/shared";
import type { LucideIcon } from "lucide-react";
import { Building2, ClipboardList, Cog, UserRound, Users } from "lucide-react";

export type NavItem = { to: string; label: string; icon: LucideIcon; roles: readonly Role[] };

export const staff = ["owner", "admin", "dispatcher"] as const;
const admins = ["owner", "admin"] as const;

/**
 * Every navigation entry and which roles see it. The API enforces the same rules
 * (permissions.ts); hiding a link here is only for a clean UI, never for security.
 */
export const navItems: readonly NavItem[] = [
  { to: "/orders", label: "Work orders", icon: ClipboardList, roles: staff },
  { to: "/my-orders", label: "My orders", icon: ClipboardList, roles: ["technician"] },
  { to: "/customers", label: "Customers", icon: Building2, roles: [...staff, "technician"] },
  { to: "/machines", label: "Machines", icon: Cog, roles: [...staff, "technician"] },
  { to: "/members", label: "Members", icon: Users, roles: admins },
  { to: "/portal", label: "My machines", icon: Cog, roles: ["customer"] },
  { to: "/portal/orders", label: "My orders", icon: UserRound, roles: ["customer"] },
];

export const navForRole = (role: Role) => navItems.filter((item) => item.roles.includes(role));

/** Where each role lands after sign-in and when it opens "/". */
export const startPathForRole = (role: Role): string => {
  switch (role) {
    case "technician":
      return "/my-orders";
    case "customer":
      return "/portal";
    default:
      return "/orders";
  }
};

export const roleLabel: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  dispatcher: "Dispatcher",
  technician: "Technician",
  customer: "Customer",
};

/** Route handle for child routes that open as a panel over their page, such as "Edit customer". */
export const panel = { panel: true };

export const isPanel = (handle: unknown) => (handle as typeof panel | undefined)?.panel === true;
