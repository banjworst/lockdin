import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { weekDays, type WeeksAgo } from "./format";

// Both queries call database functions that run as the signed-in user, so row-level
// security decides which sessions count. See supabase/migrations/*_weekly_totals.sql.

export interface LeaderboardRow {
  userId: string;
  username: string;
  displayName: string;
  totalSeconds: number;
  /** 1 is first; ties share a rank. Null for members with no time this week. */
  rank: number | null;
}

export interface Leaderboard {
  rows: LeaderboardRow[];
  /** The week's Monday and Sunday on the group's clock (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
}

export interface MyWeeklyTotals {
  goals: WeeklyGoalTotal[];
  /** The week's Monday and Sunday on the user's clock (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
}

export interface WeeklyGoalTotal {
  goalId: string;
  /** Null for the common goal of a group you have since left. */
  title: string | null;
  /** Set for a group's common goal. */
  groupName: string | null;
  totalSeconds: number;
}

const LOAD_ERROR = "Could not load weekly totals. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

/**
 * Every member's time on the group's goals for this week or last, optionally for one
 * goal, highest first. Null if the user can't see the group (it has no members to them).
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
  return {
    firstDay: first.week_first_day,
    lastDay: first.week_last_day,
    rows: data.map((row) => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      totalSeconds: Number(row.total_seconds),
      // The generated types miss that rank can be null.
      rank: (row.rank as number | null) ?? null,
    })),
  };
}

/**
 * The user's own time per goal for this week or last, highest first. `timezone` is the
 * user's own (the database uses the same one from their profile) and only labels the week.
 */
export async function getMyWeeklyTotals(timezone: string, weeksAgo: WeeksAgo): Promise<MyWeeklyTotals> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_weekly_totals", { p_weeks_ago: weeksAgo });
  if (error) {
    fail("Failed to load weekly totals", error);
  }
  // Reading the clock is allowed here: the Supabase client has opted this request out of prerendering.
  const { firstDay, lastDay } = weekDays(timezone, Date.now(), weeksAgo);
  const goals = data.map((row) => ({
    goalId: row.goal_id,
    // The generated types miss that these can be null.
    title: (row.goal_title as string | null) ?? null,
    groupName: (row.group_name as string | null) ?? null,
    totalSeconds: Number(row.total_seconds),
  }));
  return { goals, firstDay, lastDay };
}
