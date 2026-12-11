import { Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { AuthLayout } from "@/features/auth/auth-layout";
import { SignInPage } from "@/features/auth/sign-in-page";
import { SignUpPage } from "@/features/auth/sign-up-page";
import { PageLoading, PlaceholderPage } from "@/shared/ui/page";
import { navItems, panel, staff } from "./navigation";
import {
  AcceptInvitationPage,
  CreateWorkOrderPage,
  CustomerFormSheet,
  CustomerListPage,
  MachineDetailPage,
  MachineFormSheet,
  MachineListPage,
  InviteSheet,
  MembersPage,
  MyOrdersPage,
  PortalMachinesPage,
  PortalOrderPage,
  PortalOrdersPage,
  ServiceRequestSheet,
  WorkOrderDetailPage,
  WorkOrderListPage,
} from "./pages";
import { NotFound, RequireRole, Root, StartRedirect } from "./root";

// Pages that are built. Every other nav entry shows a placeholder.
const pages: Record<string, ReactNode> = {
  "/orders": <WorkOrderListPage />,
  "/customers": <CustomerListPage />,
  "/machines": <MachineListPage />,
  "/my-orders": <MyOrdersPage />,
  "/members": <MembersPage />,
  "/portal": <PortalMachinesPage />,
  "/portal/orders": <PortalOrdersPage />,
};

// Child routes rendered in a page's <Outlet />, such as a panel over a list.
const pageChildren: Record<string, RouteObject[]> = {
  "/customers": [
    { path: "new", element: <CustomerFormSheet />, handle: panel },
    { path: ":id/edit", element: <CustomerFormSheet />, handle: panel },
  ],
  "/machines": [{ path: "new", element: <MachineFormSheet />, handle: panel }],
  "/members": [{ path: "invite", element: <InviteSheet />, handle: panel }],
  "/portal": [{ path: "request", element: <ServiceRequestSheet />, handle: panel }],
};

// Which task builds each remaining page. Move it to `pages` when that task lands.
const pageTask: Record<string, string> = {};

export const routes: RouteObject[] = [
  // Public: every other page needs a session.
  {
    element: <AuthLayout />,
    children: [
      { path: "/sign-in", element: <SignInPage /> },
      { path: "/sign-up", element: <SignUpPage /> },
    ],
  },
  // Public too, but a signed-in user stays: they may be joining another organization.
  {
    path: "/invite/:id",
    element: (
      <Suspense fallback={<PageLoading />}>
        <AcceptInvitationPage />
      </Suspense>
    ),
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
        path: "/portal/orders/:id",
        element: (
          <RequireRole roles={["customer"]}>
            <PortalOrderPage />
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
        children: [{ path: "edit", element: <MachineFormSheet />, handle: panel }],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];
