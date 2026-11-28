// Live weekly time (PRD 4.7): a running session counts toward the leaderboard and
// weekly totals while it runs. The database returns each total as of when the page
// loaded, plus how many more seconds the running part can add before its "Still Lockd
// In?" pause or the end of the week. The page adds the time that has passed since it
// loaded, once a minute (matching progress bars, PRD 4.3), and re-ranks.

/** Time as the server read it, and how much more a running session can add. */
export interface LiveTotal {
  totalSeconds: number;
  /** Seconds the running part can still add, or null when nothing is running. */
  secondsLeft: number | null;
}

/**
 * The total `elapsedMs` after the page loaded, rounded down to the whole minute so the
 * number moves once a minute.
 */
export function liveSeconds(total: LiveTotal, elapsedMs: number): number {
  if (total.secondsLeft === null || elapsedMs <= 0) {
    return total.totalSeconds;
  }
  const elapsedMinutes = Math.floor(elapsedMs / 60_000) * 60;
  return total.totalSeconds + Math.min(elapsedMinutes, Math.max(0, total.secondsLeft));
}

/** Seconds from now until `untilIso`, or null when there is no running part. */
export function secondsUntil(untilIso: string | null, nowMs: number): number | null {
  if (untilIso === null) {
    return null;
  }
  return Math.max(0, Math.floor((Date.parse(untilIso) - nowMs) / 1000));
}

export interface RankableRow {
  displayName: string;
  username: string;
  totalSeconds: number;
}

/**
 * Highest time first, then by name. Ties share a rank ("1, 1, 3"); anyone with no time
 * has a null rank. Matches group_leaderboard in the database.
 */
export function rankRows<T extends RankableRow>(rows: readonly T[]): (T & { rank: number | null })[] {
  const sorted = [...rows].sort(
    (a, b) =>
      b.totalSeconds - a.totalSeconds ||
      compareText(a.displayName, b.displayName) ||
      compareText(a.username, b.username),
  );
  let rank = 0;
  return sorted.map((row, index) => {
    if (index === 0 || row.totalSeconds !== sorted[index - 1]!.totalSeconds) {
      rank = index + 1;
    }
    return { ...row, rank: row.totalSeconds > 0 ? rank : null };
  });
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
