import type {
  Customer,
  ErrorCode,
  FieldError,
  Paginated,
  UpdateCustomerInput,
  WorkOrder,
  WorkOrderEvent,
  WorkOrderSummary,
} from "@fieldops/shared";
import {
  assignWorkOrderInputSchema,
  createChecklistItemInputSchema,
  updateChecklistItemInputSchema,
  createCustomerInputSchema,
  createTimeEntryInputSchema,
  createWorkOrderInputSchema,
  customerListQuerySchema,
  memberListQuerySchema,
  nextStatus,
  transitionWorkOrderInputSchema,
  updateCustomerInputSchema,
  workOrderListQuerySchema,
} from "@fieldops/shared";
import { http, HttpResponse } from "msw";
import {
  checklists,
  customers,
  me,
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

const includesText = (text: string, q: string | undefined) =>
  !q || text.toLowerCase().includes(q.toLowerCase());

// "*" matches any origin, so the same handlers work in the browser and in Node tests.
export const handlers = [
  http.get("*/api/v1/me", () => HttpResponse.json(me)),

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
    const order: WorkOrder = {
      id: crypto.randomUUID(),
      number: `WO-${1001 + workOrders.length}`,
      title: input.title,
      description: input.description,
      status: "NEW",
      priority: input.priority,
      source: "INTERNAL",
      customer: { id: customer.id, name: customer.name },
      machine: null,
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

  http.get("*/api/v1/members", ({ request }) => {
    const query = memberListQuerySchema.parse(queryOf(request));
    const matches = members.filter((member) => !query.role || member.role === query.role);
    return HttpResponse.json(page(matches, query.page, query.pageSize));
  }),
];
