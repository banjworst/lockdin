// Projected finish date (PRD 4.8): "If you keep going at this rate, you will finish by [date]".
//
// Pace is the time logged over a recent window, averaged per day. The window is the last 28
// days, or the goal's whole life if it is younger (but never under 7 days), so one long
// session moves the date a little rather than pulling it in by weeks. A running session counts
// as it goes, so the date updates live.
//
// Focus score logic (Phase 3) belongs in this folder too (CLAUDE.md: one tested module in /lib).

const MS_PER_DAY = 86_400_000;

/** The longest stretch of history pace looks at. */
export const PACE_WINDOW_DAYS = 28;
/** A new goal's pace is still averaged over at least this many days. */
export const MIN_PACE_WINDOW_DAYS = 7;
/** Below this much recent time there is too little to project from. */
export const MIN_RECENT_SECONDS = 30 * 60;
/** Further out than this, a date is not useful; say the pace is too slow instead. */
export const MAX_PROJECTION_DAYS = 5 * 365;

export interface Stretch {
  startedAtMs: number;
  endedAtMs: number;
}

export interface ProjectionInput {
  /** Null when the goal has no target. */
  targetSeconds: number | null;
  /** All time logged on the goal, including a running session. */
  totalSeconds: number;
  /** Time logged inside the pace window (see recentSeconds), including a running session. */
  recentSeconds: number;
  goalCreatedAtMs: number;
  /** "Now" for the projection: when the page loaded, so server and browser agree. */
  asOfMs: number;
  /** YYYY-MM-DD, or null. */
  deadline: string | null;
  /** IANA timezone whose calendar the finish date is on (the viewer's own). */
  timezone: string;
}

export type Projection =
  | { kind: "no-target" }
  | { kind: "reached" }
  | { kind: "not-enough-data" }
  | { kind: "too-slow" }
  | {
      kind: "on-pace";
      /** YYYY-MM-DD on the timezone's calendar. */
      finishDate: string;
      /** Days between the finish date and the deadline: positive is ahead, negative behind. */
      daysAhead: number | null;
    };

/** How many days the pace is averaged over for a goal created at `goalCreatedAtMs`. */
export function paceWindowDays(goalCreatedAtMs: number, asOfMs: number): number {
  const ageDays = Math.max(0, asOfMs - goalCreatedAtMs) / MS_PER_DAY;
  return Math.min(PACE_WINDOW_DAYS, Math.max(MIN_PACE_WINDOW_DAYS, Math.ceil(ageDays)));
}

/** Seconds of the stretches that fall inside the pace window ending at `asOfMs`. */
export function recentSeconds(stretches: readonly Stretch[], windowDays: number, asOfMs: number): number {
  const windowStartMs = asOfMs - windowDays * MS_PER_DAY;
  const totalMs = stretches.reduce((sum, { startedAtMs, endedAtMs }) => {
    const overlap = Math.min(endedAtMs, asOfMs) - Math.max(startedAtMs, windowStartMs);
    return overlap > 0 ? sum + overlap : sum;
  }, 0);
  return Math.floor(totalMs / 1000);
}

/** Where the goal is headed at its recent pace. */
export function projectFinish(input: ProjectionInput): Projection {
  const { targetSeconds, totalSeconds, deadline } = input;
  if (targetSeconds === null || targetSeconds <= 0) {
    return { kind: "no-target" };
  }
  const remainingSeconds = targetSeconds - totalSeconds;
  if (remainingSeconds <= 0) {
    return { kind: "reached" };
  }
  if (input.recentSeconds < MIN_RECENT_SECONDS) {
    return { kind: "not-enough-data" };
  }
  const secondsPerDay = input.recentSeconds / paceWindowDays(input.goalCreatedAtMs, input.asOfMs);
  const daysToGo = Math.ceil(remainingSeconds / secondsPerDay);
  if (daysToGo > MAX_PROJECTION_DAYS) {
    return { kind: "too-slow" };
  }
  const finishDate = addDays(calendarDate(input.asOfMs, input.timezone), daysToGo);
  return {
    kind: "on-pace",
    finishDate,
    daysAhead: deadline === null ? null : daysBetween(finishDate, deadline),
  };
}

/** The YYYY-MM-DD date it is at `ms` in `timezone`. */
export function calendarDate(ms: number, timezone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

function dateToUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function addDays(date: string, days: number): string {
  return new Date(dateToUtcMs(date) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((dateToUtcMs(to) - dateToUtcMs(from)) / MS_PER_DAY);
}

