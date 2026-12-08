const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });

/** "Oct 2, 2026": a timestamp shown as a day. */
export const formatDay = (iso: string) => day.format(new Date(iso));

const plainDay = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * "Mar 15, 2022" for a plain date like installedOn ("2022-03-15"). Read as UTC, so the day
 * does not shift in time zones west of UTC.
 */
export const formatPlainDate = (date: string) => plainDay.format(new Date(date));
