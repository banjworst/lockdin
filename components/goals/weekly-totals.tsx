import type { ReactElement } from "react";
import { formatDuration } from "@/lib/goals/format";
import { timezoneLabel } from "@/lib/timezones";
import { formatWeekRange } from "@/lib/weeks/format";
import { getMyWeeklyTotals } from "@/lib/weeks/queries";

interface WeeklyTotalsProps {
  /** The user's own timezone: personal weeks run Monday to Sunday on their clock. */
  timezone: string;
}

/** The user's time this week, in total and per goal (PRD 4.7). Counts finished sessions. */
export async function WeeklyTotals({ timezone }: WeeklyTotalsProps): Promise<ReactElement> {
  const { goals: totals, firstDay, lastDay } = await getMyWeeklyTotals(timezone, 0);
  const weekSeconds = totals.reduce((sum, goal) => sum + goal.totalSeconds, 0);

  return (
    <section aria-labelledby="weekly-totals-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="weekly-totals-heading" className="font-semibold">
          This week
        </h2>
        <p className="text-sm text-zinc-500">
          {formatWeekRange(firstDay, lastDay)} · Resets Monday at midnight, {timezoneLabel(timezone)}
        </p>
      </div>
      <p className="font-mono text-2xl tabular-nums" aria-label={`Total this week: ${formatDuration(weekSeconds)}`}>
        {formatDuration(weekSeconds)}
      </p>
      {totals.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">No sessions finished this week yet.</p>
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
    </section>
  );
}
