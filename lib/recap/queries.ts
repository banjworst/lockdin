import { hoursToSeconds } from "@/lib/goals/format";
import { listMyGoals } from "@/lib/goals/queries";
import { listMyGroups } from "@/lib/groups/queries";
import { projectFinish, type Projection } from "@/lib/progress/projection";
import { getMyStreak, getMyWeeklyTargetHours } from "@/lib/progress/queries";
import type { Streak } from "@/lib/progress/streak";
import type { WeeksAgo } from "@/lib/weeks/format";
import { getGroupLeaderboard, getMyWeeklyTotals } from "@/lib/weeks/queries";
import { advancedGoals, groupChampion, weekChange, type RecapChampion, type RecapChange, type RecapGoal } from "./recap";

export interface WeeklyRecap {
  weeksAgo: WeeksAgo;
  /** The week's Monday and Sunday on the user's clock (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
  totalSeconds: number;
  change: RecapChange;
  targetSeconds: number | null;
  goals: RecapGoal[];
  champions: RecapChampion[];
  /** As of now (a streak is about today, not the recap's week). */
  streak: Streak;
  /** Your goals with a target that aren't done yet, and where they're headed now. */
  finishes: { goalId: string; title: string; projection: Projection }[];
}

/** Everything the recap shows for the week `weeksAgo` weeks back. */
export async function getWeeklyRecap(userId: string, timezone: string, weeksAgo: WeeksAgo): Promise<WeeklyRecap> {
  const [week, previous, targetHours, streak, groups, goals] = await Promise.all([
    getMyWeeklyTotals(timezone, weeksAgo),
    getMyWeeklyTotals(timezone, weeksAgo + 1),
    getMyWeeklyTargetHours(userId),
    getMyStreak(timezone),
    listMyGroups(userId),
    listMyGoals(userId),
  ]);
  // Each group's leaderboard is on the group's own clock.
  const boards = await Promise.all(groups.map((group) => getGroupLeaderboard(group.id, weeksAgo, null)));

  const sum = (totals: { totalSeconds: number }[]): number => totals.reduce((total, goal) => total + goal.totalSeconds, 0);
  const totalSeconds = sum(week.goals);

  return {
    weeksAgo,
    firstDay: week.firstDay,
    lastDay: week.lastDay,
    totalSeconds,
    change: weekChange(totalSeconds, sum(previous.goals)),
    targetSeconds: targetHours === null ? null : hoursToSeconds(targetHours),
    goals: advancedGoals(week.goals),
    champions: groups.flatMap((group, index) => {
      const board = boards[index];
      return board ? [groupChampion(group, board.rows, userId)] : [];
    }),
    streak,
    finishes: goals.flatMap((goal) => {
      if (goal.targetHours === null || !goal.pace) {
        return [];
      }
      const projection = projectFinish({
        targetSeconds: hoursToSeconds(goal.targetHours),
        totalSeconds: goal.loggedSeconds,
        recentSeconds: goal.pace.recentSeconds,
        goalCreatedAtMs: goal.pace.goalCreatedAtMs,
        asOfMs: goal.pace.asOfMs,
        deadline: goal.deadline,
        timezone,
      });
      return projection.kind === "reached" ? [] : [{ goalId: goal.id, title: goal.title, projection }];
    }),
  };
}
