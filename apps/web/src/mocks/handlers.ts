import type { Paginated, WorkOrder, WorkOrderSummary } from "@fieldops/shared";
import {
  createWorkOrderInputSchema,
  customerListQuerySchema,
  workOrderListQuerySchema,
} from "@fieldops/shared";
import { http, HttpResponse } from "msw";
import { customers, me, workOrders } from "./data";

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

const includesText = (text: string, q: string | undefined) =>
  !q || text.toLowerCase().includes(q.toLowerCase());

// "*" matches any origin, so the same handlers work in the browser and in Node tests.
export const handlers = [
  http.get("*/api/v1/me", () => HttpResponse.json(me)),

  http.get("*/api/v1/customers", ({ request }) => {
    const query = customerListQuerySchema.parse(queryOf(request));
    const matches = customers.filter((customer) => includesText(customer.name, query.q));
    return HttpResponse.json(page(matches, query.page, query.pageSize));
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
      return HttpResponse.json(
        {
          type: "about:blank",
          title: "Validation failed",
          status: 400,
          code: "VALIDATION_FAILED",
          errors: [{ path: "customerId", message: "Customer not found" }],
        },
        { status: 400, headers: { "Content-Type": "application/problem+json" } },
      );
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
];
