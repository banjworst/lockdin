import { hoursToSeconds } from "@/lib/goals/format";
import { getGoalWithPace } from "@/lib/goals/queries";
import { projectFinish, type Projection } from "@/lib/progress/projection";
import { getMyStreak, getMyWeeklyTargetHours } from "@/lib/progress/queries";
import type { Streak } from "@/lib/progress/streak";
import { getMyWeeklyTotals } from "@/lib/weeks/queries";

// What the session-complete sheet shows when a session ends: the time it added, the goal's
// progress and projected finish date, the streak, and the week against its target.

export interface SessionCompleteSummary {
  sessionId: string;
  /** The session's owner (the signed-in user): photos upload into their folder. */
  userId: string;
  goalId: string;
  goalTitle: string;
  /** Set for a group's common goal. */
  groupName: string | null;
  addedSeconds: number;
  /** The goal's total, including this session. */
  goalLoggedSeconds: number;
  goalTargetHours: number | null;
  projection: Projection;
  streak: Streak;
  weekSeconds: number;
  weeklyTargetSeconds: number | null;
}

/**
 * Builds the summary for a session that just ended. Null if the goal can't be read (the
 * sheet is a bonus; ending the session never depends on it).
 */
export async function getSessionCompleteSummary(
  ended: { sessionId: string; goalId: string; addedSeconds: number },
  userId: string,
  timezone: string,
): Promise<SessionCompleteSummary | null> {
  const [goal, streak, week, targetHours] = await Promise.all([
    getGoalWithPace(ended.goalId),
    getMyStreak(timezone),
    getMyWeeklyTotals(timezone, 0),
    getMyWeeklyTargetHours(userId),
  ]);
  if (!goal) {
    return null;
  }
  return {
    sessionId: ended.sessionId,
    userId,
    goalId: goal.id,
    goalTitle: goal.title,
    groupName: goal.groupName,
    addedSeconds: ended.addedSeconds,
    goalLoggedSeconds: goal.loggedSeconds,
    goalTargetHours: goal.targetHours,
    projection: projectFinish({
      targetSeconds: goal.targetHours === null ? null : hoursToSeconds(goal.targetHours),
      totalSeconds: goal.loggedSeconds,
      recentSeconds: goal.pace.recentSeconds,
      goalCreatedAtMs: goal.pace.goalCreatedAtMs,
      asOfMs: goal.pace.asOfMs,
      deadline: goal.deadline,
      timezone,
    }),
    streak,
    weekSeconds: week.goals.reduce((sum, total) => sum + total.totalSeconds, 0),
    weeklyTargetSeconds: targetHours === null ? null : hoursToSeconds(targetHours),
  };
}
