import type {
  ChecklistItem,
  Customer,
  DemoRole,
  Invitation,
  Machine,
  MachineHistoryItem,
  Member,
  MeResponse,
  TimeEntry,
  WorkOrder,
  WorkOrderEvent,
} from "@fieldops/shared";

export const me: MeResponse = {
  user: { id: "u-maria", name: "Maria Dispatcher", email: "maria@example.test" },
  organization: {
    id: "org-1",
    name: "Nordic Service AB",
    slug: "nordic-service-ab",
    isDemo: false,
  },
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

const demoUsers: Record<DemoRole, MeResponse["user"]> = {
  dispatcher: me.user,
  technician: { id: "u-ali", name: "Ali Technician", email: "ali@example.test" },
  customer: { id: "u-bakery", name: "Nordic Bakery contact", email: "bakery@example.test" },
};

/** The session in a demo organization (FO-050), as each of the three demo users. */
export const demoMe = (role: DemoRole): MeResponse => ({
  user: demoUsers[role],
  organization: { ...me.organization, name: "Demo Service AB", isDemo: true },
  role,
  customerId: role === "customer" ? "c-1" : null,
});

const ali = { id: "u-ali", name: "Ali K." };
const sara = { id: "u-sara", name: "Sara L." };

export const members: Member[] = [
  {
    id: "m-maria",
    userId: me.user.id,
    name: me.user.name,
    email: me.user.email,
    role: "dispatcher",
    customer: null,
  },
  {
    id: "m-ali",
    userId: ali.id,
    name: ali.name,
    email: "ali@example.test",
    role: "technician",
    customer: null,
  },
  {
    id: "m-sara",
    userId: sara.id,
    name: sara.name,
    email: "sara@example.test",
    role: "technician",
    customer: null,
  },
  {
    id: "m-eva",
    userId: "u-eva",
    name: "Eva N.",
    email: "eva@example.test",
    role: "owner",
    customer: null,
  },
  {
    id: "m-jonas",
    userId: "u-jonas",
    name: "Jonas B.",
    email: "jonas@bakery.example",
    role: "customer",
    customer: { id: "c-1", name: "Nordic Bakery" },
  },
];

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** Like the invitations table: the stored status. "expired" is computed from expiresAt. */
export type MockInvitation = Invitation & { status: "pending" | "accepted" | "canceled" };

// Relative dates, so the pending ones stay valid whenever the mock runs.
export const invitations: MockInvitation[] = [
  {
    id: "inv-ali",
    email: "ali.new@example.test",
    role: "technician",
    customer: null,
    expiresAt: daysFromNow(6),
    createdAt: daysFromNow(-1),
    status: "pending",
  },
  {
    id: "inv-lisa",
    email: "lisa@lundcafe.example",
    role: "customer",
    customer: { id: "c-2", name: "Lund Café" },
    expiresAt: daysFromNow(5),
    createdAt: daysFromNow(-2),
    status: "pending",
  },
  {
    id: "inv-expired",
    email: "old.invite@example.test",
    role: "dispatcher",
    customer: null,
    expiresAt: daysFromNow(-1),
    createdAt: daysFromNow(-8),
    status: "pending",
  },
  {
    id: "inv-used",
    email: "sara@example.test",
    role: "technician",
    customer: null,
    expiresAt: daysFromNow(3),
    createdAt: daysFromNow(-4),
    status: "accepted",
  },
];

export const workOrders: WorkOrder[] = [
  {
    id: "wo-4",
    number: "WO-1004",
    title: "Pump leaking oil",
    status: "NEW",
    priority: "HIGH",
    customer: { id: "c-1", name: "Nordic Bakery", address: "Storgatan 1, Lund" },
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
    customer: { id: "c-2", name: "Lund Café", address: "Kyrkgatan 5, Lund" },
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
    customer: { id: "c-1", name: "Nordic Bakery", address: "Storgatan 1, Lund" },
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
    customer: { id: "c-3", name: "Berg Hotel", address: "Hamngatan 9, Malmö" },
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

/** The machines the work orders above point to (m-1 to m-4), plus an archived one. */
export const machines: Machine[] = [
  {
    id: "m-1",
    customer: { id: "c-1", name: "Nordic Bakery" },
    name: "Oven 2",
    model: "Rational iCombi Pro 10",
    serialNumber: "E11SI2203154",
    location: "Kitchen, back wall",
    installedOn: "2022-03-15",
    notes: "Water filter changed yearly",
    hourMeter: null,
    nextServiceHours: null,
    lastServiceAt: "2026-10-02T14:00:00.000Z",
    archivedAt: null,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
  {
    id: "m-2",
    customer: { id: "c-2", name: "Lund Café" },
    name: "Espresso 1",
    model: "La Marzocco Linea PB",
    serialNumber: "LM-88123",
    location: null,
    installedOn: null,
    notes: null,
    hourMeter: null,
    nextServiceHours: null,
    lastServiceAt: null,
    archivedAt: null,
    createdAt: "2026-11-10T09:00:00.000Z",
  },
  {
    id: "m-3",
    customer: { id: "c-1", name: "Nordic Bakery" },
    name: "Mixer",
    model: "Hobart HL600",
    serialNumber: null,
    location: "Bakery floor",
    installedOn: "2020-06-01",
    notes: null,
    hourMeter: null,
    nextServiceHours: null,
    lastServiceAt: null,
    archivedAt: null,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
  {
    id: "m-4",
    customer: { id: "c-3", name: "Berg Hotel" },
    name: "Dishwasher",
    model: "Winterhalter PT-M",
    serialNumber: "WH-5521",
    location: "Main kitchen",
    installedOn: null,
    notes: null,
    hourMeter: null,
    nextServiceHours: null,
    lastServiceAt: null,
    archivedAt: null,
    createdAt: "2026-11-20T09:00:00.000Z",
  },
  {
    id: "m-5",
    customer: { id: "c-1", name: "Nordic Bakery" },
    name: "Old proofer",
    model: null,
    serialNumber: null,
    location: null,
    installedOn: null,
    notes: null,
    hourMeter: null,
    nextServiceHours: null,
    lastServiceAt: null,
    archivedAt: "2026-12-01T09:00:00.000Z",
    createdAt: "2026-10-01T09:00:00.000Z",
  },
];

/**
 * Finished orders that only show up in a machine's service history. They are not in
 * `workOrders`, so the order list keeps its four open orders.
 */
export const pastServices: (MachineHistoryItem & { machineId: string })[] = [
  {
    machineId: "m-1",
    id: "wo-old-2",
    number: "WO-0987",
    title: "Yearly service",
    status: "COMPLETED",
    assignee: sara,
    createdAt: "2026-09-28T08:00:00.000Z",
    completedAt: "2026-10-02T14:00:00.000Z",
    totalMinutes: 90,
    checklist: { done: 8, total: 8 },
  },
  {
    machineId: "m-1",
    id: "wo-old-1",
    number: "WO-0912",
    title: "Door seal replaced",
    status: "COMPLETED",
    assignee: ali,
    createdAt: "2026-03-09T08:00:00.000Z",
    completedAt: "2026-03-11T11:00:00.000Z",
    totalMinutes: 45,
    checklist: { done: 0, total: 0 },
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
  machines: structuredClone(machines),
  workOrders: structuredClone(workOrders),
  members: structuredClone(members),
  invitations: structuredClone(invitations),
};

/** Handlers change the lists in place (create, edit). Tests call this so each starts fresh. */
export const resetMockData = () => {
  Object.assign(me, structuredClone(initial.me));
  customers.splice(0, customers.length, ...structuredClone(initial.customers));
  machines.splice(0, machines.length, ...structuredClone(initial.machines));
  workOrders.splice(0, workOrders.length, ...structuredClone(initial.workOrders));
  members.splice(0, members.length, ...structuredClone(initial.members));
  invitations.splice(0, invitations.length, ...structuredClone(initial.invitations));
  seedEvents();
  seedChecklists();
  seedTimeEntries();
};
