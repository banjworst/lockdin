// Weeks run Monday to Sunday (PRD 4.7). The database decides which sessions fall in a
// week (supabase/migrations/*_weekly_totals.sql); these helpers only label weeks and
// read the week picker from the URL.

/** Which week a board shows, counted back from this week (0). */
export type WeeksAgo = number;

/** Far enough back for any group; keeps a hand-typed URL from asking for year 1. */
export const MAX_WEEKS_AGO = 5200;

/**
 * "?week=3" shows the week three weeks back; "?week=last" (older links) is 1.
 * Anything else shows this week.
 */
export function readWeeksAgo(value: string | readonly string[] | undefined): WeeksAgo {
  if (value === "last") {
    return 1;
  }
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value)) {
    return 0;
  }
  return Math.min(Number(value), MAX_WEEKS_AGO);
}

/** "This week", "Last week", "3 weeks ago". */
export function weekLabel(weeksAgo: WeeksAgo): string {
  if (weeksAgo <= 0) {
    return "This week";
  }
  return weeksAgo === 1 ? "Last week" : `${weeksAgo} weeks ago`;
}

const DAY_MS = 86_400_000;

/** A YYYY-MM-DD calendar date as a UTC midnight, so date math never crosses a DST change. */
function utcDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's date (YYYY-MM-DD) on the given timezone's clock. */
export function localDay(timezone: string, nowMs: number): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

/** The Monday and Sunday of the week containing `nowMs` on the timezone's clock, `weeksAgo` weeks back. */
export function weekDays(timezone: string, nowMs: number, weeksAgo: WeeksAgo = 0): { firstDay: string; lastDay: string } {
  const today = utcDate(localDay(timezone, nowMs));
  // getUTCDay: Sunday is 0. Days since Monday: Monday 0 ... Sunday 6.
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  const monday = new Date(today.getTime() - (sinceMonday + 7 * weeksAgo) * DAY_MS);
  return { firstDay: isoDay(monday), lastDay: isoDay(new Date(monday.getTime() + 6 * DAY_MS)) };
}

function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(utcDate(day));
}

/** "Nov 23 – 29", "Nov 30 – Dec 6", or "Dec 28, 2026 – Jan 3, 2027" across a new year. */
export function formatWeekRange(firstDay: string, lastDay: string): string {
  const sameYear = firstDay.slice(0, 4) === lastDay.slice(0, 4);
  if (!sameYear) {
    const full: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
    return `${formatDay(firstDay, full)} – ${formatDay(lastDay, full)}`;
  }
  const sameMonth = firstDay.slice(0, 7) === lastDay.slice(0, 7);
  const end = sameMonth ? formatDay(lastDay, { day: "numeric" }) : formatDay(lastDay, { month: "short", day: "numeric" });
  return `${formatDay(firstDay, { month: "short", day: "numeric" })} – ${end}`;
}
