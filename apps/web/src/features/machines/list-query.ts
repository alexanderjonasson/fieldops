import type { MachineListQuery } from "@fieldops/shared";
import { machineListQuerySchema } from "@fieldops/shared";

const defaults = machineListQuerySchema.parse({});

/** Reads the list query from the URL. Hand-edited, invalid values fall back to the defaults. */
export const parseListQuery = (params: URLSearchParams): MachineListQuery => {
  const parsed = machineListQuerySchema.safeParse(Object.fromEntries(params));
  return parsed.success ? parsed.data : defaults;
};

/** The query as search params without defaults: `/machines?customerId=c-1&q=oven`. */
export const toSearchParams = (query: Partial<MachineListQuery>): URLSearchParams => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === defaults[key as keyof MachineListQuery]) continue;
    params.set(key, String(value));
  }
  return params;
};

/** True when the user narrowed the list, so an empty result means "no matches". */
export const hasFilters = (query: MachineListQuery) => Boolean(query.q ?? query.customerId);
