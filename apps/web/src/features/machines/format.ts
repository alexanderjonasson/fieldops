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

const hours = new Intl.NumberFormat("en");

/** "2,460 h". */
export const formatHours = (value: number) => `${hours.format(value)} h`;

/** Service counts as due this many hours before the next service reading. */
const dueSoonHours = 50;

/** True when the meter is past, or within 50 h of, the next service. */
export const isServiceDue = (machine: {
  hourMeter: number | null;
  nextServiceHours: number | null;
}) =>
  machine.hourMeter !== null &&
  machine.nextServiceHours !== null &&
  machine.hourMeter >= machine.nextServiceHours - dueSoonHours;
