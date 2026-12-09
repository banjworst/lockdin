import type { ReactElement } from "react";
import { hoursToSeconds } from "@/lib/goals/format";
import { timezoneLabel } from "@/lib/timezones";
import { formatWeekRange } from "@/lib/weeks/format";
import { getMyWeeklyTotals } from "@/lib/weeks/queries";
import { LiveWeeklyTotals } from "./live-weekly-totals";

interface WeeklyTotalsProps {
  /** The user's own timezone: personal weeks run Monday to Sunday on their clock. */
  timezone: string;
  /** The user's weekly hour target, or null. */
  targetHours: number | null;
}

/** The user's time this week, in total and per goal (PRD 4.7). Includes a running session. */
export async function WeeklyTotals({ timezone, targetHours }: WeeklyTotalsProps): Promise<ReactElement> {
  const { goals: totals, firstDay, lastDay, loadedAtMs } = await getMyWeeklyTotals(timezone, 0);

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
      <LiveWeeklyTotals
        goals={totals}
        loadKey={String(loadedAtMs)}
        targetSeconds={targetHours === null ? null : hoursToSeconds(targetHours)}
      />
    </section>
  );
}
