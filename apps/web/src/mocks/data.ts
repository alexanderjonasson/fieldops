import type {
  ChecklistItem,
  Customer,
  Member,
  MeResponse,
  TimeEntry,
  WorkOrder,
  WorkOrderEvent,
} from "@fieldops/shared";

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
const sara = { id: "u-sara", name: "Sara L." };

export const members: Member[] = [
  {
    id: "m-maria",
    userId: me.user.id,
    name: me.user.name,
    email: me.user.email,
    role: "dispatcher",
  },
  { id: "m-ali", userId: ali.id, name: ali.name, email: "ali@example.test", role: "technician" },
  {
    id: "m-sara",
    userId: sara.id,
    name: sara.name,
    email: "sara@example.test",
    role: "technician",
  },
];

export const workOrders: WorkOrder[] = [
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
    description: "",
    source: "INTERNAL",
    version: 0,
    completedAt: null,
  },
  {
    id: "wo-3",
    number: "WO-1003",
    title: "Yearly service",
    status: "ASSIGNED",
    priority: "NORMAL",
    customer: { id: "c-2", name: "Lund Café" },
    machine: { id: "m-2", name: "Espresso 1" },
    assignee: sara,
    scheduledFor: "2026-12-09T08:00:00.000Z",
    createdAt: "2026-12-06T08:00:00.000Z",
    description: "",
    source: "INTERNAL",
    version: 0,
    completedAt: null,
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
    description: "",
    source: "INTERNAL",
    version: 0,
    completedAt: null,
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
    description: "",
    source: "INTERNAL",
    version: 0,
    completedAt: null,
  },
];

/** Timeline per order id, newest first. Seeded with a CREATED event for each order. */
export const workOrderEvents = new Map<string, WorkOrderEvent[]>();
const seedEvents = () => {
  workOrderEvents.clear();
  for (const order of workOrders) {
    workOrderEvents.set(order.id, [
      {
        id: `e-${order.id}`,
        type: "CREATED",
        actor: { id: me.user.id, name: me.user.name },
        fromStatus: null,
        toStatus: "NEW",
        assignee: null,
        createdAt: order.createdAt,
      },
    ]);
  }
};
seedEvents();

/** Checklist per order id. WO-1002 matches docs/design/order-detail.svg: 2 of 4 done. */
export const checklists = new Map<string, ChecklistItem[]>();
const seedChecklists = () => {
  checklists.clear();
  const done = { done: true, doneBy: ali, doneAt: "2026-12-05T13:45:00.000Z" };
  const open = { done: false, doneBy: null, doneAt: null };
  checklists.set("wo-2", [
    { id: "ci-1", label: "Read error log", ...done },
    { id: "ci-2", label: "Check power supply", ...done },
    { id: "ci-3", label: "Replace control board", ...open },
    { id: "ci-4", label: "Test run 10 min", ...open },
  ]);
};
seedChecklists();

/** Time entries per order id. WO-1002 matches docs/design/order-detail.svg: 1 h 30 min by Ali. */
export const timeEntries = new Map<string, TimeEntry[]>();
const seedTimeEntries = () => {
  timeEntries.clear();
  timeEntries.set("wo-2", [
    {
      id: "te-2",
      minutes: 30,
      workedOn: "2026-12-06",
      note: "Ordered part",
      user: ali,
      createdAt: "2026-12-06T15:00:00.000Z",
    },
    {
      id: "te-1",
      minutes: 60,
      workedOn: "2026-12-05",
      note: "Troubleshooting",
      user: ali,
      createdAt: "2026-12-05T14:00:00.000Z",
    },
  ]);
};
seedTimeEntries();

const initial = {
  me: structuredClone(me),
  customers: structuredClone(customers),
  workOrders: structuredClone(workOrders),
};

/** Handlers change the lists in place (create, edit). Tests call this so each starts fresh. */
export const resetMockData = () => {
  Object.assign(me, structuredClone(initial.me));
  customers.splice(0, customers.length, ...structuredClone(initial.customers));
  workOrders.splice(0, workOrders.length, ...structuredClone(initial.workOrders));
  seedEvents();
  seedChecklists();
  seedTimeEntries();
};
