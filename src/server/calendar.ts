export const portalTimeZone = 'Africa/Lagos';
const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: portalTimeZone });

/** The calendar day in Lagos, as YYYY-MM-DD. */
export function calendarDay(date: Date) {
  return dateKey.format(date);
}

/** True for a real day written as YYYY-MM-DD, so 2026-02-31 is refused. */
export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(+date) && date.toISOString().startsWith(value);
}
