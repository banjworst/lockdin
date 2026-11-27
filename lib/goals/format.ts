const SECONDS_PER_HOUR = 3600;

/** "0 h", "1.5 h", "40 h": hours with at most one decimal place. */
export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} h`;
}

export function secondsToHours(seconds: number): number {
  return seconds / SECONDS_PER_HOUR;
}

/** Percent of the target reached, 0-100, or null when the goal has no target. */
export function progressPercent(loggedHours: number, targetHours: number | null): number | null {
  if (targetHours === null || targetHours <= 0) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round((loggedHours / targetHours) * 100)));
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
