import { localDay, type WeeksAgo } from "@/lib/weeks/format";

// The weekly recap (PRD 8): a look back at one week, in-app only (decision P4).
// Home offers it on Sunday (this week so far) and on Monday (the week that just ended).

/** Which week Home offers a recap of today, on the user's clock: null on other days. */
export function recapWeekToOffer(timezone: string, nowMs: number): WeeksAgo | null {
  const weekday = new Date(`${localDay(timezone, nowMs)}T00:00:00Z`).getUTCDay();
  if (weekday === 0) {
    return 0;
  }
  return weekday === 1 ? 1 : null;
}

/** "?week=0" is this week; anything else is last week, the usual recap. */
export function readRecapWeek(value: string | readonly string[] | undefined): WeeksAgo {
  return value === "0" ? 0 : 1;
}

export interface RecapGoal {
  goalId: string;
  title: string;
  groupName: string | null;
  seconds: number;
}

export interface RecapChampion {
  groupId: string;
  groupName: string;
  /** Everyone tied for first. Empty when nobody in the group logged time. */
  names: string[];
  youWon: boolean;
  /** When you were first: whoever tied with you. */
  tiedWith: string[];
  /** Your rank, or null if you logged no time in the group's goals. */
  yourRank: number | null;
}

export type RecapChange =
  | { kind: "first" }
  | { kind: "same" }
  | { kind: "up"; seconds: number }
  | { kind: "down"; seconds: number };

/** How this week compares with the one before. "first" when the week before had no time. */
export function weekChange(seconds: number, previousSeconds: number): RecapChange {
  if (previousSeconds <= 0) {
    return { kind: "first" };
  }
  // Within a minute reads as the same.
  const difference = seconds - previousSeconds;
  if (Math.abs(difference) < 60) {
    return { kind: "same" };
  }
  return difference > 0 ? { kind: "up", seconds: difference } : { kind: "down", seconds: -difference };
}

/** Goals that got time this week, most first; a group you've left shows as its group. */
export function advancedGoals(
  totals: readonly { goalId: string; title: string | null; groupName: string | null; totalSeconds: number }[],
): RecapGoal[] {
  return totals
    .filter((total) => total.totalSeconds > 0)
    .map((total) => ({
      goalId: total.goalId,
      title: total.title ?? (total.groupName ? `${total.groupName} goal` : "A group goal"),
      groupName: total.groupName,
      seconds: total.totalSeconds,
    }))
    .sort((a, b) => b.seconds - a.seconds);
}

/** First place in one group's leaderboard for the week. */
export function groupChampion(
  group: { id: string; name: string },
  rows: readonly { userId: string; displayName: string; rank: number | null }[],
  viewerId: string,
): RecapChampion {
  const winners = rows.filter((row) => row.rank === 1);
  return {
    groupId: group.id,
    groupName: group.name,
    names: winners.map((row) => row.displayName),
    youWon: winners.some((row) => row.userId === viewerId),
    tiedWith: winners.filter((row) => row.userId !== viewerId).map((row) => row.displayName),
    yourRank: rows.find((row) => row.userId === viewerId)?.rank ?? null,
  };
}

/** "Ana", "Ana and Ben", "Ana, Ben and Cleo". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? "";
  }
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** recapWeekToOffer for right now. Call only after the request has read cookies (cacheComponents). */
export function recapWeekToOfferNow(timezone: string): WeeksAgo | null {
  return recapWeekToOffer(timezone, Date.now());
}
