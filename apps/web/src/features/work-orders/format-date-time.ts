const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** "Dec 9, 2026, 9:00 AM" in the browser's time zone. */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
