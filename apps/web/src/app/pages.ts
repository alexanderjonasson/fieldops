import { lazy } from "react";

// Signed-in pages load as their own chunks; sign-in and sign-up stay in the first download (FO-061).
export const CustomerFormSheet = lazy(() =>
  import("@/features/customers/customer-form-sheet").then((m) => ({
    default: m.CustomerFormSheet,
  })),
);
export const CustomerListPage = lazy(() =>
  import("@/features/customers/customer-list-page").then((m) => ({ default: m.CustomerListPage })),
);
export const CreateWorkOrderPage = lazy(() =>
  import("@/features/work-orders/create-work-order-page").then((m) => ({
    default: m.CreateWorkOrderPage,
  })),
);
export const MachineDetailPage = lazy(() =>
  import("@/features/machines/machine-detail-page").then((m) => ({
    default: m.MachineDetailPage,
  })),
);
export const MachineFormSheet = lazy(() =>
  import("@/features/machines/machine-form-sheet").then((m) => ({ default: m.MachineFormSheet })),
);
export const MachineListPage = lazy(() =>
  import("@/features/machines/machine-list-page").then((m) => ({ default: m.MachineListPage })),
);
export const MyOrdersPage = lazy(() =>
  import("@/features/work-orders/my-orders-page").then((m) => ({ default: m.MyOrdersPage })),
);
export const WorkOrderDetailPage = lazy(() =>
  import("@/features/work-orders/work-order-detail-page").then((m) => ({
    default: m.WorkOrderDetailPage,
  })),
);
export const WorkOrderListPage = lazy(() =>
  import("@/features/work-orders/work-order-list-page").then((m) => ({
    default: m.WorkOrderListPage,
  })),
);
export const PortalMachinesPage = lazy(() =>
  import("@/features/portal/portal-machines-page").then((m) => ({
    default: m.PortalMachinesPage,
  })),
);
export const PortalOrdersPage = lazy(() =>
  import("@/features/portal/portal-orders-page").then((m) => ({ default: m.PortalOrdersPage })),
);
export const PortalOrderPage = lazy(() =>
  import("@/features/portal/portal-order-page").then((m) => ({ default: m.PortalOrderPage })),
);
export const ServiceRequestSheet = lazy(() =>
  import("@/features/portal/service-request-sheet").then((m) => ({
    default: m.ServiceRequestSheet,
  })),
);
export const MembersPage = lazy(() =>
  import("@/features/members/members-page").then((m) => ({ default: m.MembersPage })),
);
export const InviteSheet = lazy(() =>
  import("@/features/members/invite-sheet").then((m) => ({ default: m.InviteSheet })),
);
// Public, but only reached through an invitation link: not worth the first download.
export const AcceptInvitationPage = lazy(() =>
  import("@/features/members/accept-invitation-page").then((m) => ({
    default: m.AcceptInvitationPage,
  })),
);
