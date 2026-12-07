import type { CustomerListQuery } from "@fieldops/shared";
import { customerListQuerySchema } from "@fieldops/shared";

const defaults = customerListQuerySchema.parse({});

/** Reads the list query from the URL. Hand-edited, invalid values fall back to the defaults. */
export const parseListQuery = (params: URLSearchParams): CustomerListQuery => {
  const parsed = customerListQuerySchema.safeParse(Object.fromEntries(params));
  return parsed.success ? parsed.data : defaults;
};

/** The query as search params without defaults: `/customers?q=bakery&includeArchived=true`. */
export const toSearchParams = (query: Partial<CustomerListQuery>): URLSearchParams => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === defaults[key as keyof CustomerListQuery]) continue;
    params.set(key, String(value));
  }
  return params;
};
