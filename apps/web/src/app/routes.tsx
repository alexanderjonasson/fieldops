import type { ReactNode } from "react";
import type { RouteObject } from "react-router";
import { AuthLayout } from "@/features/auth/auth-layout";
import { SignInPage } from "@/features/auth/sign-in-page";
import { SignUpPage } from "@/features/auth/sign-up-page";
import { CustomerFormSheet } from "@/features/customers/customer-form-sheet";
import { CustomerListPage } from "@/features/customers/customer-list-page";
import { MachineDetailPage } from "@/features/machines/machine-detail-page";
import { MachineFormSheet } from "@/features/machines/machine-form-sheet";
import { MachineListPage } from "@/features/machines/machine-list-page";
import { CreateWorkOrderPage } from "@/features/work-orders/create-work-order-page";
import { MyOrdersPage } from "@/features/work-orders/my-orders-page";
import { WorkOrderDetailPage } from "@/features/work-orders/work-order-detail-page";
import { WorkOrderListPage } from "@/features/work-orders/work-order-list-page";
import { PlaceholderPage } from "@/shared/ui/page";
import { navItems, staff } from "./navigation";
import { NotFound, RequireRole, Root, StartRedirect } from "./root";

// Pages that are built. Every other nav entry shows a placeholder.
const pages: Record<string, ReactNode> = {
  "/orders": <WorkOrderListPage />,
  "/customers": <CustomerListPage />,
  "/machines": <MachineListPage />,
  "/my-orders": <MyOrdersPage />,
};

// Child routes rendered in a page's <Outlet />, such as a panel over a list.
const pageChildren: Record<string, RouteObject[]> = {
  "/customers": [
    { path: "new", element: <CustomerFormSheet /> },
    { path: ":id/edit", element: <CustomerFormSheet /> },
  ],
  "/machines": [{ path: "new", element: <MachineFormSheet /> }],
};

// Which task builds each remaining page. Move it to `pages` when that task lands.
const pageTask: Record<string, string> = {
  "/members": "FO-036",
  "/portal": "FO-046",
  "/portal/orders": "FO-046",
};

export const routes: RouteObject[] = [
  // Public: every other page needs a session.
  {
    element: <AuthLayout />,
    children: [
      { path: "/sign-in", element: <SignInPage /> },
      { path: "/sign-up", element: <SignUpPage /> },
    ],
  },
  {
    path: "/",
    element: <Root />,
    children: [
      { index: true, element: <StartRedirect /> },
      ...navItems.map(({ to, label, roles }) => ({
        path: to,
        element: (
          <RequireRole roles={roles}>
            {pages[to] ?? <PlaceholderPage title={label} task={pageTask[to] ?? "a later task"} />}
          </RequireRole>
        ),
        children: pageChildren[to],
      })),
      {
        path: "/orders/new",
        element: (
          <RequireRole roles={staff}>
            <CreateWorkOrderPage />
          </RequireRole>
        ),
      },
      {
        path: "/orders/:id",
        element: (
          <RequireRole roles={[...staff, "technician"]}>
            <WorkOrderDetailPage />
          </RequireRole>
        ),
      },
      {
        path: "/machines/:id",
        element: (
          <RequireRole roles={[...staff, "technician"]}>
            <MachineDetailPage />
          </RequireRole>
        ),
        children: [{ path: "edit", element: <MachineFormSheet /> }],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];
