import type { WorkOrderListQuery } from "@fieldops/shared";
import { workOrderListQuerySchema } from "@fieldops/shared";

const defaults = workOrderListQuerySchema.parse({});

/** Reads the list query from the URL. Hand-edited, invalid values fall back to the defaults. */
export const parseListQuery = (params: URLSearchParams): WorkOrderListQuery => {
  const parsed = workOrderListQuerySchema.safeParse(Object.fromEntries(params));
  return parsed.success ? parsed.data : defaults;
};

/**
 * The query as URL search params, leaving out defaults so links stay short
 * (`/orders?status=NEW`). The page URL and the API request use the same params.
 */
export const toSearchParams = (query: Partial<WorkOrderListQuery>): URLSearchParams => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === defaults[key as keyof WorkOrderListQuery]) continue;
    params.set(key, String(value));
  }
  return params;
};

/** True when the user narrowed the list, so an empty result means "no matches", not "no orders". */
export const hasFilters = (query: WorkOrderListQuery) =>
  Boolean(query.status ?? query.assigneeId ?? query.customerId ?? query.q);
