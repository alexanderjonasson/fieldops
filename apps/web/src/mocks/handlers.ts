import type { Paginated } from "@fieldops/shared";
import { customerListQuerySchema, workOrderListQuerySchema } from "@fieldops/shared";
import { http, HttpResponse } from "msw";
import { customers, me, workOrders } from "./data";

const page = <T>(items: T[], pageNumber: number, pageSize: number): Paginated<T> => ({
  items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
  page: pageNumber,
  pageSize,
  total: items.length,
});

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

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
        includesText(`${order.number} ${order.title} ${order.customer.name}`, query.q),
    );
    return HttpResponse.json(page(matches, query.page, query.pageSize));
  }),
];
