import type { RouteObject } from "react-router";
import { AuthLayout } from "@/features/auth/auth-layout";
import { SignInPage } from "@/features/auth/sign-in-page";
import { SignUpPage } from "@/features/auth/sign-up-page";
import { PlaceholderPage } from "@/shared/ui/page";
import { navItems } from "./navigation";
import { NotFound, RequireRole, Root, StartRedirect } from "./root";

// Which task builds each page. Replace the placeholder when that task lands.
const pageTask: Record<string, string> = {
  "/orders": "FO-018",
  "/my-orders": "FO-043",
  "/customers": "FO-016",
  "/machines": "FO-035",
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
            <PlaceholderPage title={label} task={pageTask[to] ?? "a later task"} />
          </RequireRole>
        ),
      })),
      { path: "*", element: <NotFound /> },
    ],
  },
];
