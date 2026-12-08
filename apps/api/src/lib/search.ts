/** Escapes LIKE wildcards: Prisma passes `contains` to Postgres ILIKE as is (FO-070). */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** Case-insensitive "contains q" filter for a text column, with q taken literally. */
export const containsText = (q: string) => ({
  contains: escapeLike(q),
  mode: "insensitive" as const,
});
