import { z } from "zod";

export const idSchema = z.string().min(1);
export const isoDateTimeSchema = z.iso.datetime();

/**
 * The latest plain date ("2026-12-08") a past-only date field accepts: tomorrow in UTC. The
 * server runs in UTC, and in Sweden "today" can already be tomorrow there (FO-069, FO-074).
 */
export const latestPastDate = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

/** Query-string paging: values arrive as strings, so they are coerced. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  });

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};
