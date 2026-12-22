import type {
  Photo,
  Customer,
  ErrorCode,
  InvitationPreview,
  MeResponse,
  Machine,
  MachineDetail,
  UpdateMachineInput,
  FieldError,
  Paginated,
  PortalMachine,
  PortalOrder,
  PortalOrderSummary,
  UpdateCustomerInput,
  WorkOrder,
  WorkOrderEvent,
  WorkOrderSummary,
} from "@fieldops/shared";
import {
  assignWorkOrderInputSchema,
  createInvitationInputSchema,
  invitationListQuerySchema,
  invitationSignUpInputSchema,
  roleSchema,
  createChecklistItemInputSchema,
  updateChecklistItemInputSchema,
  createCustomerInputSchema,
  createMachineInputSchema,
  machineHistoryQuerySchema,
  machineListQuerySchema,
  updateMachineInputSchema,
  createTimeEntryInputSchema,
  createWorkOrderInputSchema,
  createServiceRequestInputSchema,
  customerListQuerySchema,
  demoSwitchInputSchema,
  memberListQuerySchema,
  updateMemberInputSchema,
  portalMachineListQuerySchema,
  portalOrderListQuerySchema,
  toPortalStatus,
  nextStatus,
  transitionWorkOrderInputSchema,
  updateCustomerInputSchema,
  workOrderListQuerySchema,
} from "@fieldops/shared";
import { delay, http, HttpResponse } from "msw";
import {
  checklists,
  customers,
  demoMe,
  invitations,
  machines,
  type MockInvitation,
  me,
  pastServices,
  members,
  timeEntries,
  workOrderEvents,
  workOrders,
} from "./data";

const page = <T>(items: T[], pageNumber: number, pageSize: number): Paginated<T> => ({
  items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
  page: pageNumber,
  pageSize,
  total: items.length,
});

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

const byKey: Record<string, (order: WorkOrderSummary) => string> = {
  createdAt: (order) => order.createdAt,
  number: (order) => order.number,
};

const sortOrders = (orders: WorkOrderSummary[], sort: string) => {
  const descending = sort.startsWith("-");
  const key = byKey[sort.replace("-", "")] ?? byKey.createdAt!;
  return [...orders].sort((a, b) => key(a).localeCompare(key(b)) * (descending ? -1 : 1));
};

const problem = (status: number, title: string, code: ErrorCode, errors?: FieldError[]) =>
  HttpResponse.json(
    { type: "about:blank", title, status, code, ...(errors ? { errors } : {}) },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

const validationFailed = (errors: FieldError[]) =>
  problem(400, "Validation failed", "VALIDATION_FAILED", errors);

/**
 * Dev aid: sessionStorage.setItem("fieldops.mockRole", "owner") and reload to view the mock app
 * as another role, e.g. the members page, which only owners and admins see. Tests never set it.
 */
const mockMe = (): MeResponse => {
  const role = roleSchema.safeParse(globalThis.sessionStorage?.getItem("fieldops.mockRole"));
  if (!role.success) return me;
  // A mock customer user belongs to the portal customer, like CustomerAccess in the API.
  return { ...me, role: role.data, customerId: role.data === "customer" ? portalCustomerId : null };
};

/** The customer the mock portal shows (FO-046): Nordic Bakery. */
export const portalCustomerId = "c-1";

/** The portal's view of the customer's orders, with the same fields as the API (FO-045). */
const portalOrders = (): PortalOrder[] => {
  const current = workOrders
    .filter((order) => order.customer.id === portalCustomerId)
    .map((order) => ({
      id: order.id,
      number: order.number,
      title: order.title,
      machine: order.machine,
      status: toPortalStatus(order.status),
      createdAt: order.createdAt,
      updatedAt: order.completedAt ?? order.createdAt,
      description: order.description,
      completedAt: order.completedAt,
    }));
  const past = pastServices
    .filter((service) =>
      machines.some((m) => m.id === service.machineId && m.customer.id === portalCustomerId),
    )
    .map((service) => ({
      id: service.id,
      number: service.number,
      title: service.title,
      machine: {
        id: service.machineId,
        name: machines.find((m) => m.id === service.machineId)?.name ?? "",
      },
      status: toPortalStatus(service.status),
      createdAt: service.createdAt,
      updatedAt: service.completedAt ?? service.createdAt,
      description: "",
      completedAt: service.completedAt,
    }));
  return [...current, ...past].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

const invitationStatus = (invitation: MockInvitation): InvitationPreview["status"] =>
  invitation.status !== "pending"
    ? invitation.status
    : Date.parse(invitation.expiresAt) > Date.now()
      ? "pending"
      : "expired";

const invitationUnavailable = () =>
  problem(410, "This invitation can no longer be used", "INVITATION_UNAVAILABLE");
const invitationNotFound = () => problem(404, "Invitation not found", "NOT_FOUND");

/** Joins the mock organization: marks the invitation used and answers the new MeResponse. */
const join = (invitation: MockInvitation, user: MeResponse["user"]): MeResponse => {
  invitation.status = "accepted";
  if (!members.some((member) => member.userId === user.id)) {
    members.push({
      id: crypto.randomUUID(),
      userId: user.id,
      name: user.name,
      email: user.email,
      role: invitation.role,
      customer: invitation.customer,
    });
  }
  return {
    user,
    organization: me.organization,
    role: invitation.role,
    customerId: invitation.customer?.id ?? null,
  };
};

const customerNotFound = () => problem(404, "Customer not found", "NOT_FOUND");
const workOrderNotFound = () => problem(404, "Work order not found", "NOT_FOUND");
const versionConflict = () =>
  problem(409, "The work order was changed by someone else", "VERSION_CONFLICT");

/** Applies a change like the API: bumps the version and adds an event to the timeline. */
const saveChange = (
  order: WorkOrder,
  change: Partial<WorkOrder>,
  event: Pick<WorkOrderEvent, "type" | "toStatus" | "assignee">,
) => {
  const fromStatus = order.status;
  Object.assign(order, change, { version: order.version + 1 });
  workOrderEvents.get(order.id)?.unshift({
    id: crypto.randomUUID(),
    actor: { id: me.user.id, name: me.user.name },
    fromStatus,
    createdAt: new Date().toISOString(),
    ...event,
  });
  return HttpResponse.json(order);
};

const toFieldErrors = (issues: readonly { path: PropertyKey[]; message: string }[]) =>
  issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));

const optionalFields = ["orgNumber", "address", "contactEmail", "phone"] as const;

/** The optional fields that were sent, with "" stored as null like the API does. */
const customerFields = (input: UpdateCustomerInput) => {
  const fields: Partial<Pick<Customer, (typeof optionalFields)[number]>> = {};
  for (const field of optionalFields) {
    const value = input[field];
    if (value !== undefined) fields[field] = value || null;
  }
  return fields;
};

const machineNotFound = () => problem(404, "Machine not found", "NOT_FOUND");

const machineTextFields = ["model", "serialNumber", "location", "installedOn", "notes"] as const;

/** Mirrors the API: checks the customer and the serial number, stores "" as null. */
const applyMachineInput = (
  machine: Machine,
  input: UpdateMachineInput,
): FieldError[] | undefined => {
  if (input.customerId !== undefined) {
    const customer = customers.find((c) => c.id === input.customerId);
    if (!customer) return [{ path: "customerId", message: "Customer not found" }];
    if (customer.archivedAt) return [{ path: "customerId", message: "Customer is archived" }];
    machine.customer = { id: customer.id, name: customer.name };
  }
  if (
    input.serialNumber &&
    machines.some((m) => m.id !== machine.id && m.serialNumber === input.serialNumber)
  ) {
    return [{ path: "serialNumber", message: "Serial number is already in use" }];
  }
  if (input.name !== undefined) machine.name = input.name;
  for (const field of machineTextFields) {
    const value = input[field];
    if (value !== undefined) machine[field] = value || null;
  }
  for (const field of ["hourMeter", "nextServiceHours"] as const) {
    const value = input[field];
    if (value !== undefined) machine[field] = value ? Number(value) : null;
  }
  return undefined;
};

const closedStatuses = new Set(["COMPLETED", "INVOICED", "CANCELLED"]);

const includesText = (text: string, q: string | undefined) =>
  !q || text.toLowerCase().includes(q.toLowerCase());

// "*" matches any origin, so the same handlers work in the browser and in Node tests.
const photoLists = new Map<string, Photo[]>();
const photoBlobs = new Map<string, Blob>();
const photosOf = (key: string) => {
  const list = photoLists.get(key) ?? [];
  photoLists.set(key, list);
  return list;
};

export const handlers = [
  // Dev aid: sessionStorage "fieldops.mockSlowServer" = seconds makes the health check slow,
  // to see the waking-server banner (FO-052).
  http.get("*/api/health", async () => {
    const seconds = Number(globalThis.sessionStorage?.getItem("fieldops.mockSlowServer"));
    if (seconds > 0) await delay(seconds * 1000);
    return HttpResponse.json({ status: "ok" });
  }),

  http.get("*/api/v1/me", () => HttpResponse.json(mockMe())),

  // Same rules as the API: archived hidden by default, search on name, org number, email
  // and phone, sorted by name.
  http.get("*/api/v1/customers", ({ request }) => {
    const query = customerListQuerySchema.parse(queryOf(request));
    const matches = customers
      .filter(
        (customer) =>
          (query.includeArchived || !customer.archivedAt) &&
          includesText(
            [customer.name, customer.orgNumber, customer.contactEmail, customer.phone].join(" "),
            query.q,
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    return HttpResponse.json(page(matches, query.page, query.pageSize));
  }),

  http.get("*/api/v1/customers/:id", ({ params }) => {
    const customer = customers.find((c) => c.id === params.id);
    return customer ? HttpResponse.json(customer) : customerNotFound();
  }),

  http.post("*/api/v1/customers", async ({ request }) => {
    const parsed = createCustomerInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    const customer: Customer = {
      id: crypto.randomUUID(),
      name: parsed.data.name,
      orgNumber: null,
      address: null,
      contactEmail: null,
      phone: null,
      ...customerFields(parsed.data),
      archivedAt: null,
      createdAt: new Date().toISOString(),
    };
    customers.push(customer);
    return HttpResponse.json(customer, { status: 201 });
  }),

  http.patch("*/api/v1/customers/:id", async ({ params, request }) => {
    const customer = customers.find((c) => c.id === params.id);
    if (!customer) return customerNotFound();
    const parsed = updateCustomerInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    Object.assign(customer, customerFields(parsed.data));
    if (parsed.data.name !== undefined) customer.name = parsed.data.name;
    return HttpResponse.json(customer);
  }),

  // Archive keeps the first date. Machines and work orders stay as they are.
  http.post("*/api/v1/customers/:id/:action", ({ params }) => {
    const customer = customers.find((c) => c.id === params.id);
    if (!customer || (params.action !== "archive" && params.action !== "restore")) {
      return customerNotFound();
    }
    customer.archivedAt =
      params.action === "archive" ? (customer.archivedAt ?? new Date().toISOString()) : null;
    return HttpResponse.json(customer);
  }),

  // Same rules as the API: archived hidden by default, search on name, model and serial
  // number, filter by customer, sorted by name.
  http.get("*/api/v1/machines", ({ request }) => {
    const query = machineListQuerySchema.parse(queryOf(request));
    const matches = machines
      .filter(
        (machine) =>
          (query.includeArchived || !machine.archivedAt) &&
          (!query.customerId || machine.customer.id === query.customerId) &&
          includesText([machine.name, machine.model, machine.serialNumber].join(" "), query.q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    return HttpResponse.json(page(matches, query.page, query.pageSize));
  }),

  http.get("*/api/v1/machines/:id", ({ params }) => {
    const machine = machines.find((m) => m.id === params.id);
    if (!machine) return machineNotFound();
    const detail: MachineDetail = {
      ...machine,
      openOrderCount: workOrders.filter(
        (order) => order.machine?.id === machine.id && !closedStatuses.has(order.status),
      ).length,
    };
    return HttpResponse.json(detail);
  }),

  http.get("*/api/v1/machines/:id/history", ({ params, request }) => {
    if (!machines.some((m) => m.id === params.id)) return machineNotFound();
    const query = machineHistoryQuerySchema.parse(queryOf(request));
    const current = workOrders
      .filter((order) => order.machine?.id === params.id)
      .map((order) => {
        const items = checklists.get(order.id) ?? [];
        return {
          id: order.id,
          number: order.number,
          title: order.title,
          status: order.status,
          assignee: order.assignee,
          createdAt: order.createdAt,
          completedAt: order.completedAt,
          totalMinutes: (timeEntries.get(order.id) ?? []).reduce((sum, e) => sum + e.minutes, 0),
          checklist: { done: items.filter((item) => item.done).length, total: items.length },
        };
      });
    const past = pastServices
      .filter((entry) => entry.machineId === params.id)
      .map(({ machineId: _machineId, ...entry }) => entry);
    const history = [...current, ...past].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return HttpResponse.json(page(history, query.page, query.pageSize));
  }),

  http.post("*/api/v1/machines", async ({ request }) => {
    const parsed = createMachineInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    const machine: Machine = {
      id: crypto.randomUUID(),
      customer: { id: "", name: "" },
      name: parsed.data.name,
      model: null,
      serialNumber: null,
      location: null,
      installedOn: null,
      notes: null,
      hourMeter: null,
      nextServiceHours: null,
      lastServiceAt: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    };
    const errors = applyMachineInput(machine, parsed.data);
    if (errors) return validationFailed(errors);
    machines.push(machine);
    return HttpResponse.json(machine, { status: 201 });
  }),

  http.patch("*/api/v1/machines/:id", async ({ params, request }) => {
    const machine = machines.find((m) => m.id === params.id);
    if (!machine) return machineNotFound();
    const parsed = updateMachineInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    const moves =
      parsed.data.customerId !== undefined && parsed.data.customerId !== machine.customer.id;
    if (moves && workOrders.some((order) => order.machine?.id === machine.id)) {
      return validationFailed([
        {
          path: "customerId",
          message: "Machine has work orders and cannot move to another customer",
        },
      ]);
    }
    // Validate on a copy, so a field error leaves the stored machine unchanged.
    const draft = structuredClone(machine);
    const errors = applyMachineInput(draft, parsed.data);
    if (errors) return validationFailed(errors);
    Object.assign(machine, draft);
    return HttpResponse.json(machine);
  }),

  // Archive keeps the first date; restore needs the machine's customer to be active.
  http.post("*/api/v1/machines/:id/:action", ({ params }) => {
    const machine = machines.find((m) => m.id === params.id);
    if (!machine) return machineNotFound();
    if (params.action === "archive") {
      machine.archivedAt ??= new Date().toISOString();
    } else if (params.action === "restore") {
      if (machine.archivedAt && customers.find((c) => c.id === machine.customer.id)?.archivedAt) {
        return validationFailed([{ path: "customerId", message: "Customer is archived" }]);
      }
      machine.archivedAt = null;
    } else {
      return machineNotFound();
    }
    return HttpResponse.json(machine);
  }),

  http.get("*/api/v1/work-orders", ({ request }) => {
    const query = workOrderListQuerySchema.parse(queryOf(request));
    const matches = workOrders.filter(
      (order) =>
        (!query.status || order.status === query.status) &&
        (!query.assigneeId ||
          order.assignee?.id === (query.assigneeId === "me" ? me.user.id : query.assigneeId)) &&
        (!query.customerId || order.customer.id === query.customerId) &&
        includesText(`${order.number} ${order.title} ${order.customer.name}`, query.q),
    );
    return HttpResponse.json(page(sortOrders(matches, query.sort), query.page, query.pageSize));
  }),

  // Adds the order to the in-memory list, so it shows up in mock mode until the page reloads.
  http.post("*/api/v1/work-orders", async ({ request }) => {
    const input = createWorkOrderInputSchema.parse(await request.json());
    const customer = customers.find((c) => c.id === input.customerId);
    if (!customer) {
      return validationFailed([{ path: "customerId", message: "Customer not found" }]);
    }
    const machine = input.machineId ? machines.find((m) => m.id === input.machineId) : undefined;
    if (input.machineId && machine?.customer.id !== customer.id) {
      return validationFailed([
        { path: "machineId", message: "Machine does not belong to this customer" },
      ]);
    }
    const order: WorkOrder = {
      id: crypto.randomUUID(),
      number: `WO-${1001 + workOrders.length}`,
      title: input.title,
      description: input.description,
      status: "NEW",
      priority: input.priority,
      source: "INTERNAL",
      customer: { id: customer.id, name: customer.name, address: customer.address },
      machine: machine ? { id: machine.id, name: machine.name } : null,
      assignee: null,
      scheduledFor: input.scheduledFor ?? null,
      createdAt: new Date().toISOString(),
      completedAt: null,
      version: 0,
    };
    workOrders.unshift(order);
    return HttpResponse.json(order, { status: 201 });
  }),

  http.get("*/api/v1/work-orders/:id", ({ params }) => {
    const order = workOrders.find((o) => o.id === params.id);
    return order ? HttpResponse.json(order) : workOrderNotFound();
  }),

  http.get("*/api/v1/work-orders/:id/events", ({ params }) => {
    const events = workOrderEvents.get(String(params.id));
    return events ? HttpResponse.json({ items: events }) : workOrderNotFound();
  }),

  http.post("*/api/v1/work-orders/:id/assign", async ({ params, request }) => {
    const input = assignWorkOrderInputSchema.parse(await request.json());
    const order = workOrders.find((o) => o.id === params.id);
    if (!order) return workOrderNotFound();
    if (order.version !== input.version) return versionConflict();
    const technician = members.find(
      (m) => m.userId === input.assigneeId && m.role === "technician",
    );
    if (!technician) {
      return validationFailed([
        { path: "assigneeId", message: "Choose a technician in your organization" },
      ]);
    }
    const assignee = { id: technician.userId, name: technician.name };
    const status = order.status === "NEW" ? "ASSIGNED" : order.status;
    return saveChange(
      order,
      { status, assignee },
      { type: "ASSIGNED", toStatus: status, assignee },
    );
  }),

  http.post("*/api/v1/work-orders/:id/transitions", async ({ params, request }) => {
    const input = transitionWorkOrderInputSchema.parse(await request.json());
    const order = workOrders.find((o) => o.id === params.id);
    if (!order) return workOrderNotFound();
    if (order.version !== input.version) return versionConflict();
    const status = nextStatus(order.status, input.action, {
      role: me.role,
      isAssignee: order.assignee?.id === me.user.id,
    });
    if (!status) return problem(409, "This status change is not allowed", "INVALID_TRANSITION");
    if (status === "COMPLETED" && checklists.get(order.id)?.some((item) => !item.done)) {
      return problem(409, "Finish the checklist first", "INVALID_TRANSITION");
    }
    return saveChange(
      order,
      { status, ...(status === "COMPLETED" ? { completedAt: new Date().toISOString() } : {}) },
      { type: "STATUS_CHANGED", toStatus: status, assignee: null },
    );
  }),

  http.get("*/api/v1/work-orders/:id/checklist", ({ params }) => {
    if (!workOrders.some((o) => o.id === params.id)) return workOrderNotFound();
    return HttpResponse.json({ items: checklists.get(String(params.id)) ?? [] });
  }),

  http.post("*/api/v1/work-orders/:id/checklist", async ({ params, request }) => {
    const { label } = createChecklistItemInputSchema.parse(await request.json());
    const item = { id: crypto.randomUUID(), label, done: false, doneBy: null, doneAt: null };
    const id = String(params.id);
    checklists.set(id, [...(checklists.get(id) ?? []), item]);
    return HttpResponse.json(item, { status: 201 });
  }),

  http.patch("*/api/v1/work-orders/:id/checklist/:itemId", async ({ params, request }) => {
    const input = updateChecklistItemInputSchema.parse(await request.json());
    const item = checklists.get(String(params.id))?.find((i) => i.id === params.itemId);
    if (!item) return problem(404, "Checklist item not found", "NOT_FOUND");
    if (input.label !== undefined) item.label = input.label;
    if (input.done !== undefined && input.done !== item.done) {
      Object.assign(
        item,
        input.done
          ? {
              done: true,
              doneBy: { id: me.user.id, name: me.user.name },
              doneAt: new Date().toISOString(),
            }
          : { done: false, doneBy: null, doneAt: null },
      );
    }
    return HttpResponse.json(item);
  }),

  http.delete("*/api/v1/work-orders/:id/checklist/:itemId", ({ params }) => {
    const id = String(params.id);
    checklists.set(
      id,
      (checklists.get(id) ?? []).filter((item) => item.id !== params.itemId),
    );
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/v1/work-orders/:id/time-entries", ({ params }) => {
    if (!workOrders.some((o) => o.id === params.id)) return workOrderNotFound();
    const items = timeEntries.get(String(params.id)) ?? [];
    const totalMinutes = items.reduce((sum, entry) => sum + entry.minutes, 0);
    return HttpResponse.json({ items, totalMinutes });
  }),

  http.post("*/api/v1/work-orders/:id/time-entries", async ({ params, request }) => {
    const parsed = createTimeEntryInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    const id = String(params.id);
    const entry = {
      id: crypto.randomUUID(),
      minutes: parsed.data.minutes,
      workedOn: parsed.data.workedOn ?? new Date().toISOString().slice(0, 10),
      note: parsed.data.note,
      user: { id: me.user.id, name: me.user.name },
      createdAt: new Date().toISOString(),
    };
    const items = [entry, ...(timeEntries.get(id) ?? [])];
    items.sort((a, b) => b.workedOn.localeCompare(a.workedOn));
    timeEntries.set(id, items);
    return HttpResponse.json(entry, { status: 201 });
  }),

  http.delete("*/api/v1/work-orders/:id/time-entries/:entryId", ({ params }) => {
    const id = String(params.id);
    timeEntries.set(
      id,
      (timeEntries.get(id) ?? []).filter((entry) => entry.id !== params.entryId),
    );
    return new HttpResponse(null, { status: 204 });
  }),

  // Photos (staff and portal): kept in memory for the session, like everything in mock mode.
  ...(["work-orders", "machines", "portal/orders", "portal/machines"] as const).flatMap(
    (subject) => [
      http.get(`*/api/v1/${subject}/:id/photos`, ({ params }) =>
        HttpResponse.json({ items: photosOf(`${subject}/${String(params.id)}`) }),
      ),
      http.post(`*/api/v1/${subject}/:id/photos`, async ({ params, request }) => {
        const id = crypto.randomUUID();
        const base = subject.startsWith("portal") ? "/api/v1/portal/photos" : "/api/v1/photos";
        const photo = {
          id,
          url: `${base}/${id}`,
          uploadedBy: { id: me.user.id, name: me.user.name },
          createdAt: new Date().toISOString(),
        };
        photoBlobs.set(id, await request.blob());
        photosOf(`${subject}/${String(params.id)}`).push(photo);
        return HttpResponse.json(photo, { status: 201 });
      }),
    ],
  ),

  http.get("*/api/v1/:prefix*/photos/:photoId", ({ params }) => {
    const blob = photoBlobs.get(String(params.photoId));
    return blob ? new HttpResponse(blob) : new HttpResponse(null, { status: 404 });
  }),

  http.delete("*/api/v1/:prefix*/photos/:photoId", ({ params }) => {
    for (const list of photoLists.values()) {
      const index = list.findIndex((photo) => photo.id === params.photoId);
      if (index >= 0) list.splice(index, 1);
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/v1/members", ({ request }) => {
    const query = memberListQuerySchema.parse(queryOf(request));
    const matches = members
      .filter((member) => !query.role || member.role === query.role)
      .sort((a, b) => a.name.localeCompare(b.name));
    return HttpResponse.json(page(matches, query.page, query.pageSize));
  }),

  // Changing and removing members (FO-057): the API's rules on the data. The owner-only rules
  // are left to the page, which offers only what the signed-in role may do.
  http.patch("*/api/v1/members/:id", async ({ params, request }) => {
    const member = members.find((m) => m.id === params.id);
    if (!member) return problem(404, "Member not found", "NOT_FOUND");
    const parsed = updateMemberInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    if (member.role === "customer") {
      return validationFailed([
        { path: "role", message: "A customer user keeps the customer role." },
      ]);
    }
    const owners = members.filter((m) => m.role === "owner").length;
    if (member.role === "owner" && parsed.data.role !== "owner" && owners <= 1) {
      return problem(409, "An organization needs at least one owner", "LAST_OWNER");
    }
    member.role = parsed.data.role;
    return HttpResponse.json(member);
  }),

  http.delete("*/api/v1/members/:id", ({ params }) => {
    const index = members.findIndex((m) => m.id === params.id);
    const member = members[index];
    if (!member) return problem(404, "Member not found", "NOT_FOUND");
    if (member.role === "owner" && members.filter((m) => m.role === "owner").length <= 1) {
      return problem(409, "An organization needs at least one owner", "LAST_OWNER");
    }
    if (member.userId === mockMe().user.id) {
      return problem(403, "Not allowed", "FORBIDDEN");
    }
    members.splice(index, 1);
    return new HttpResponse(null, { status: 204 });
  }),

  // Invitations (FO-036): same rules as the API.
  http.get("*/api/v1/invitations", ({ request }) => {
    const query = invitationListQuerySchema.parse(queryOf(request));
    const pending = invitations
      .filter((invitation) => invitation.status === "pending")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ status: _status, ...invitation }) => invitation);
    return HttpResponse.json(page(pending, query.page, query.pageSize));
  }),

  http.post("*/api/v1/invitations", async ({ request }) => {
    const parsed = createInvitationInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    const input = parsed.data;
    const errors: FieldError[] = [];
    if (input.role === "owner" && mockMe().role !== "owner") {
      errors.push({ path: "role", message: "Only owners can invite owners" });
    }
    if (members.some((member) => member.email.toLowerCase() === input.email)) {
      errors.push({ path: "email", message: "Already a member of this organization" });
    } else if (
      invitations.some((i) => i.email === input.email && invitationStatus(i) === "pending")
    ) {
      errors.push({
        path: "email",
        message: "Already invited. Revoke that invitation to create a new one.",
      });
    }
    const customer = input.customerId
      ? customers.find((c) => c.id === input.customerId)
      : undefined;
    if (input.customerId && !customer) {
      errors.push({ path: "customerId", message: "Customer not found" });
    } else if (customer?.archivedAt) {
      errors.push({ path: "customerId", message: "Customer is archived" });
    }
    if (errors.length > 0) return validationFailed(errors);

    const now = Date.now();
    const invitation: MockInvitation = {
      id: crypto.randomUUID(),
      email: input.email,
      role: input.role,
      customer: customer ? { id: customer.id, name: customer.name } : null,
      expiresAt: new Date(now + 7 * 86_400_000).toISOString(),
      createdAt: new Date(now).toISOString(),
      status: "pending",
    };
    invitations.push(invitation);
    const { status: _status, ...body } = invitation;
    return HttpResponse.json(body, { status: 201 });
  }),

  http.delete("*/api/v1/invitations/:id", ({ params }) => {
    const invitation = invitations.find((i) => i.id === params.id);
    if (!invitation) return invitationNotFound();
    if (invitation.status === "pending") invitation.status = "canceled";
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/v1/invites/:id", ({ params }) => {
    const invitation = invitations.find((i) => i.id === params.id);
    if (!invitation) return invitationNotFound();
    const preview: InvitationPreview = {
      id: invitation.id,
      organizationName: me.organization.name,
      email: invitation.email,
      role: invitation.role,
      customerName: invitation.customer?.name ?? null,
      status: invitationStatus(invitation),
    };
    return HttpResponse.json(preview);
  }),

  http.post("*/api/v1/invites/:id/accept", ({ params }) => {
    const invitation = invitations.find((i) => i.id === params.id);
    if (!invitation) return invitationNotFound();
    if (invitationStatus(invitation) !== "pending") return invitationUnavailable();
    const user = mockMe().user;
    if (user.email.toLowerCase() !== invitation.email) {
      return problem(403, "Not allowed", "FORBIDDEN");
    }
    return HttpResponse.json(join(invitation, user));
  }),

  http.post("*/api/v1/invites/:id/sign-up", async ({ params, request }) => {
    const invitation = invitations.find((i) => i.id === params.id);
    if (!invitation) return invitationNotFound();
    if (invitationStatus(invitation) !== "pending") return invitationUnavailable();
    const parsed = invitationSignUpInputSchema.safeParse(await request.json());
    if (!parsed.success) return validationFailed(toFieldErrors(parsed.error.issues));
    if (members.some((member) => member.email.toLowerCase() === invitation.email)) {
      return validationFailed([
        { path: "email", message: "This email already has an account. Sign in to accept." },
      ]);
    }
    const user = { id: crypto.randomUUID(), name: parsed.data.name, email: invitation.email };
    return HttpResponse.json(join(invitation, user), { status: 201 });
  }),

  // Demo mode (FO-050). The mock /me stays the regular dispatcher, so a reload leaves the demo.
  http.post("*/api/v1/demo", () => HttpResponse.json(demoMe("dispatcher"))),
  http.post("*/api/v1/demo/switch", async ({ request }) => {
    const { role } = demoSwitchInputSchema.parse(await request.json());
    return HttpResponse.json(demoMe(role));
  }),

  // Customer portal (FO-045): the portal customer's own data, without internal fields.
  http.get("*/api/v1/portal/machines", ({ request }) => {
    const query = portalMachineListQuerySchema.parse(queryOf(request));
    const orders = portalOrders();
    const items: PortalMachine[] = machines
      .filter((machine) => machine.customer.id === portalCustomerId && !machine.archivedAt)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((machine) => ({
        id: machine.id,
        name: machine.name,
        model: machine.model,
        lastServiceAt: machine.lastServiceAt,
        openOrderCount: orders.filter(
          (order) =>
            order.machine?.id === machine.id &&
            order.status !== "COMPLETED" &&
            order.status !== "CANCELLED",
        ).length,
      }));
    return HttpResponse.json(page(items, query.page, query.pageSize));
  }),

  http.get("*/api/v1/portal/orders", ({ request }) => {
    const query = portalOrderListQuerySchema.parse(queryOf(request));
    const items: PortalOrderSummary[] = portalOrders().map(
      ({ description: _description, completedAt: _completedAt, ...summary }) => summary,
    );
    return HttpResponse.json(page(items, query.page, query.pageSize));
  }),

  // Service request (FO-047): a NEW order with source CUSTOMER on one of the customer's machines.
  http.post("*/api/v1/portal/orders", async ({ request }) => {
    const input = createServiceRequestInputSchema.parse(await request.json());
    const machine = machines.find(
      (m) => m.id === input.machineId && m.customer.id === portalCustomerId,
    );
    if (!machine) return validationFailed([{ path: "machineId", message: "Machine not found" }]);
    if (machine.archivedAt) {
      return validationFailed([{ path: "machineId", message: "Machine is archived" }]);
    }
    const createdAt = new Date().toISOString();
    const order: WorkOrder = {
      id: crypto.randomUUID(),
      number: `WO-${1001 + workOrders.length}`,
      title: input.title,
      description: input.description,
      status: "NEW",
      priority: "NORMAL",
      source: "CUSTOMER",
      customer: {
        ...machine.customer,
        address: customers.find((c) => c.id === machine.customer.id)?.address ?? null,
      },
      machine: { id: machine.id, name: machine.name },
      assignee: null,
      scheduledFor: null,
      createdAt,
      completedAt: null,
      version: 0,
    };
    workOrders.unshift(order);
    const user = mockMe().user;
    workOrderEvents.set(order.id, [
      {
        id: `e-${order.id}`,
        type: "CREATED",
        actor: { id: user.id, name: user.name },
        fromStatus: null,
        toStatus: "NEW",
        assignee: null,
        createdAt,
      },
    ]);
    return HttpResponse.json(
      portalOrders().find((o) => o.id === order.id),
      { status: 201 },
    );
  }),

  http.get("*/api/v1/portal/orders/:id", ({ params }) => {
    const order = portalOrders().find((o) => o.id === params.id);
    return order ? HttpResponse.json(order) : workOrderNotFound();
  }),
];
