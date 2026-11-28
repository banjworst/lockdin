import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { weekDays, type WeeksAgo } from "./format";
import { secondsUntil } from "./live";

// Both queries call database functions (supabase/migrations/*_leaderboard_followups.sql).
// my_weekly_totals runs as the signed-in user; group_leaderboard checks membership itself.

export interface LeaderboardRow {
  userId: string;
  username: string;
  displayName: string;
  /** As of when the page loaded, including a running session. */
  totalSeconds: number;
  /** Seconds a running session can still add (see lib/weeks/live.ts); null when none. */
  secondsLeft: number | null;
  /** 1 is first; ties share a rank. Null for members with no time this week. */
  rank: number | null;
}

export interface Leaderboard {
  rows: LeaderboardRow[];
  /** The week's Monday and Sunday on the group's clock (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
  /** How many weeks back the group goes (0 in its first week). */
  weeksOfHistory: number;
  /** When this was read (ms), so the page can restart its live count on each load. */
  loadedAtMs: number;
}

export interface MyWeeklyTotals {
  goals: WeeklyGoalTotal[];
  /** The week's Monday and Sunday on the user's clock (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
  /** When this was read (ms), so the page can restart its live count on each load. */
  loadedAtMs: number;
}

export interface WeeklyGoalTotal {
  goalId: string;
  /** Null for the common goal of a group you have since left. */
  title: string | null;
  /** Set for a group's common goal. */
  groupName: string | null;
  /** As of when the page loaded, including a running session. */
  totalSeconds: number;
  /** Seconds a running session can still add; null when none. */
  secondsLeft: number | null;
}

const LOAD_ERROR = "Could not load weekly totals. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

/**
 * Every member's time on the group's goals for the week `weeksAgo` weeks back, optionally
 * for one goal, highest first. Null if the user can't see the group (it has no members to them).
 */
export async function getGroupLeaderboard(
  groupId: string,
  weeksAgo: WeeksAgo,
  goalId: string | null,
): Promise<Leaderboard | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_leaderboard", {
    p_group_id: groupId,
    p_weeks_ago: weeksAgo,
    ...(goalId ? { p_goal_id: goalId } : {}),
  });
  if (error) {
    fail("Failed to load leaderboard", error);
  }
  const first = data[0];
  if (!first) {
    return null;
  }
  // Reading the clock is allowed here: the Supabase client has opted this request out of prerendering.
  const now = Date.now();
  return {
    firstDay: first.week_first_day,
    lastDay: first.week_last_day,
    weeksOfHistory: first.weeks_of_history,
    loadedAtMs: now,
    rows: data.map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      totalSeconds: Number(row.total_seconds),
      // The generated types miss that these can be null.
      secondsLeft: secondsUntil((row.running_until as string | null) ?? null, now),
      rank: (row.rank as number | null) ?? null,
    })),
  };
}

/**
 * The user's own time per goal for the week `weeksAgo` weeks back, highest first. `timezone` is the
 * user's own (the database uses the same one from their profile) and only labels the week.
 */
export async function getMyWeeklyTotals(timezone: string, weeksAgo: WeeksAgo): Promise<MyWeeklyTotals> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_weekly_totals", { p_weeks_ago: weeksAgo });
  if (error) {
    fail("Failed to load weekly totals", error);
  }
  // Reading the clock is allowed here: the Supabase client has opted this request out of prerendering.
  const now = Date.now();
  const { firstDay, lastDay } = weekDays(timezone, now, weeksAgo);
  const goals = data.map((row) => ({
    goalId: row.goal_id,
    // The generated types miss that these can be null.
    title: (row.goal_title as string | null) ?? null,
    groupName: (row.group_name as string | null) ?? null,
    totalSeconds: Number(row.total_seconds),
    secondsLeft: secondsUntil((row.running_until as string | null) ?? null, now),
  }));
  return { goals, firstDay, lastDay, loadedAtMs: now };
}
