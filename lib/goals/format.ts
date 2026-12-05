const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/**
 * "1h 23m", "12m", "40h", "<1m", "0m": hours and whole minutes, never seconds (only the
 * live timer shows seconds). A zero part is dropped ("40h", not "40h 0m"). Under a minute
 * of real time reads "<1m", so a little logged time never looks like none.
 */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const totalMinutes = Math.floor(total / SECONDS_PER_MINUTE);
  if (totalMinutes === 0) {
    return total > 0 ? "<1m" : "0m";
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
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
