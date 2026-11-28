"use client";

import type { ReactElement } from "react";
import { useElapsedMs } from "@/components/ui/use-elapsed";
import { formatDuration } from "@/lib/goals/format";
import { liveSeconds } from "@/lib/weeks/live";
import type { WeeklyGoalTotal } from "@/lib/weeks/queries";

interface LiveWeeklyTotalsProps {
  goals: WeeklyGoalTotal[];
  /** Changes every time the server loads the totals, restarting the live count. */
  loadKey: string;
}

/** The week's total and per-goal times, adding a running session's time once a minute. */
export function LiveWeeklyTotals({ goals, loadKey }: LiveWeeklyTotalsProps): ReactElement {
  const isTicking = goals.some((goal) => goal.secondsLeft !== null && goal.secondsLeft > 0);
  const elapsedMs = useElapsedMs(loadKey, isTicking);
  const totals = goals
    .map((goal) => ({ ...goal, totalSeconds: liveSeconds(goal, elapsedMs) }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds);
  const weekSeconds = totals.reduce((sum, goal) => sum + goal.totalSeconds, 0);

  return (
    <>
      <p className="font-mono text-2xl tabular-nums" aria-label={`Total this week: ${formatDuration(weekSeconds)}`}>
        {formatDuration(weekSeconds)}
      </p>
      {totals.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">No time logged this week yet.</p>
      ) : (
        <ul aria-label="Time this week by goal" className="flex flex-col gap-1 text-sm">
          {totals.map((goal) => (
            <li key={goal.goalId} className="flex items-baseline justify-between gap-3">
              <span className="truncate">
                {goal.title ?? "A group goal you left"}
                {goal.groupName ? <span className="text-zinc-500"> · {goal.groupName}</span> : null}
              </span>
              <span className="shrink-0 font-mono tabular-nums">{formatDuration(goal.totalSeconds)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
