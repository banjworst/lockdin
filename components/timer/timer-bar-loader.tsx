import type { ReactElement } from "react";
import { getOptionalUser, getProfile } from "@/lib/auth/session";
import { getTimerState, listLoggableGoals, type LoggableGoal, type TimerState } from "@/lib/timer/queries";
import { TimerBar } from "./timer-bar";

/**
 * Loads the timer for the layout. Renders nothing for visitors who are signed out or
 * not onboarded yet (e.g. on an invite link), and a short notice instead of breaking
 * every page if loading fails.
 */
export async function TimerBarLoader(): Promise<ReactElement | null> {
  const user = await getOptionalUser();
  if (!user) {
    return null;
  }
  const data = await loadTimerData(user.id);
  if (data === "no-profile") {
    return null;
  }
  if (data === "failed") {
    return (
      <p role="alert" className="border-b border-zinc-200 px-4 py-3 text-center text-sm text-red-600 dark:border-zinc-800">
        The timer could not load. Refresh to try again.
      </p>
    );
  }
  return <TimerBar initial={data.timer} goals={data.goals} lastGoalId={data.lastGoalId} />;
}

type TimerData = { timer: TimerState; goals: LoggableGoal[]; lastGoalId: string | null };

async function loadTimerData(userId: string): Promise<TimerData | "no-profile" | "failed"> {
  try {
    const profile = await getProfile(userId);
    if (!profile) {
      return "no-profile";
    }
    const [timer, { goals, lastGoalId }] = await Promise.all([getTimerState(userId), listLoggableGoals(userId)]);
    return { timer, goals, lastGoalId };
  } catch {
    // The query helpers already logged the details.
    return "failed";
  }
}
