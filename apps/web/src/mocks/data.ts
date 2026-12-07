import type { Customer, MeResponse, WorkOrderSummary } from "@fieldops/shared";

export const me: MeResponse = {
  user: { id: "u-maria", name: "Maria Dispatcher", email: "maria@example.test" },
  organization: { id: "org-1", name: "Nordic Service AB", slug: "nordic-service-ab" },
  role: "dispatcher",
  customerId: null,
};

export const customers: Customer[] = [
  {
    id: "c-1",
    name: "Nordic Bakery",
    orgNumber: "556000-0001",
    address: "Storgatan 1, Lund",
    contactEmail: "info@nordicbakery.test",
    phone: null,
    archivedAt: null,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
  {
    id: "c-2",
    name: "Lund Café",
    orgNumber: null,
    address: "Kyrkgatan 5, Lund",
    contactEmail: null,
    phone: "046-123 45",
    archivedAt: null,
    createdAt: "2026-11-10T09:00:00.000Z",
  },
  {
    id: "c-3",
    name: "Berg Hotel",
    orgNumber: "556000-0003",
    address: "Hamngatan 9, Malmö",
    contactEmail: "drift@berghotel.test",
    phone: null,
    archivedAt: null,
    createdAt: "2026-11-20T09:00:00.000Z",
  },
  {
    id: "c-4",
    name: "Old Mill AB",
    orgNumber: null,
    address: null,
    contactEmail: null,
    phone: null,
    archivedAt: "2026-12-01T09:00:00.000Z",
    createdAt: "2026-10-01T09:00:00.000Z",
  },
];

const ali = { id: "u-ali", name: "Ali K." };

export const workOrders: WorkOrderSummary[] = [
  {
    id: "wo-4",
    number: "WO-1004",
    title: "Pump leaking oil",
    status: "NEW",
    priority: "HIGH",
    customer: { id: "c-1", name: "Nordic Bakery" },
    machine: { id: "m-1", name: "Oven 2" },
    assignee: null,
    scheduledFor: null,
    createdAt: "2026-12-07T08:00:00.000Z",
  },
  {
    id: "wo-3",
    number: "WO-1003",
    title: "Yearly service",
    status: "ASSIGNED",
    priority: "NORMAL",
    customer: { id: "c-2", name: "Lund Café" },
    machine: { id: "m-2", name: "Espresso 1" },
    assignee: { id: "u-sara", name: "Sara L." },
    scheduledFor: "2026-12-09T08:00:00.000Z",
    createdAt: "2026-12-06T08:00:00.000Z",
  },
  {
    id: "wo-2",
    number: "WO-1002",
    title: "Display error E12",
    status: "IN_PROGRESS",
    priority: "NORMAL",
    customer: { id: "c-1", name: "Nordic Bakery" },
    machine: { id: "m-3", name: "Mixer" },
    assignee: ali,
    scheduledFor: null,
    createdAt: "2026-12-05T08:00:00.000Z",
  },
  {
    id: "wo-1",
    number: "WO-1001",
    title: "Replace gasket",
    status: "WAITING_FOR_PARTS",
    priority: "LOW",
    customer: { id: "c-3", name: "Berg Hotel" },
    machine: { id: "m-4", name: "Dishwasher" },
    assignee: ali,
    scheduledFor: null,
    createdAt: "2026-12-03T08:00:00.000Z",
  },
];

const initial = { customers: structuredClone(customers), workOrders: structuredClone(workOrders) };

/** Handlers change the lists in place (create, edit). Tests call this so each starts fresh. */
export const resetMockData = () => {
  customers.splice(0, customers.length, ...structuredClone(initial.customers));
  workOrders.splice(0, workOrders.length, ...structuredClone(initial.workOrders));
};
