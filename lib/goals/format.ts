const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/**
 * "1h 23m 45s", "12m 5s", "45s", "40h", "0s". Zero units at the front and back are
 * dropped; a zero in the middle stays ("1h 0m 5s") so the value reads unambiguously.
 * Fractions of a second are dropped, never rounded up.
 */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const parts: [number, string][] = [
    [Math.floor(total / SECONDS_PER_HOUR), "h"],
    [Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE), "m"],
    [total % SECONDS_PER_MINUTE, "s"],
  ];
  const first = parts.findIndex(([value]) => value > 0);
  if (first === -1) {
    return "0s";
  }
  const last = parts.findLastIndex(([value]) => value > 0);
  return parts
    .slice(first, last + 1)
    .map(([value, unit]) => `${value}${unit}`)
    .join(" ");
}

/** A running session's time as progress bars show it: whole minutes only, so the bar moves once a minute. */
export function floorToMinute(seconds: number): number {
  return Math.max(0, Math.floor(seconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE);
}

/** Targets are entered and stored in hours (up to two decimals); progress math uses seconds. */
export function hoursToSeconds(hours: number): number {
  return Math.round(hours * SECONDS_PER_HOUR);
}

/** Exact percent of the target reached, 0-100, or null when the goal has no target. */
export function progressPercent(loggedSeconds: number, targetSeconds: number | null): number | null {
  if (targetSeconds === null || targetSeconds <= 0) {
    return null;
  }
  return Math.min(100, Math.max(0, (loggedSeconds / targetSeconds) * 100));
}

/**
 * Percent label: whole numbers from 10% up ("25%"), one decimal below ("0.4%"), and
 * "<0.1%" when time is logged but too little to show, so a few seconds never reads as 0%.
 */
export function formatPercent(percent: number, loggedSeconds: number): string {
  const oneDecimal = Math.round(percent * 10) / 10;
  if (oneDecimal >= 10) {
    return `${Math.round(percent)}%`;
  }
  if (oneDecimal === 0 && loggedSeconds > 0) {
    return "<0.1%";
  }
  return `${Number.isInteger(oneDecimal) ? oneDecimal : oneDecimal.toFixed(1)}%`;
}

/**
 * "Mar 1, 2027" for a YYYY-MM-DD deadline. Formatted in UTC because a deadline is a
 * calendar date, not an instant; converting it to a timezone could shift the day.
 */
export function formatDeadline(deadline: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${deadline}T00:00:00Z`));
}
