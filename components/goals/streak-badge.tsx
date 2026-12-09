import type { ReactElement } from "react";
import type { Streak } from "@/lib/progress/streak";

function days(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

/** The user's streak on Home (PRD 4.9): how long, and whether today still needs time. */
export function StreakBadge({ streak }: { streak: Streak }): ReactElement {
  const { current, best, paused, atRisk } = streak;
  const bestText = best > current ? ` · Best: ${days(best)}` : "";

  if (current === 0) {
    return (
      <p data-testid="streak" className="text-sm text-zinc-500">
        Log time today to start a streak{bestText}
      </p>
    );
  }
  const note = paused ? "On hold while you're Resting" : atRisk ? "Log time today to keep it going" : "Today is done";
  return (
    <p data-testid="streak" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span
        className={`rounded-full px-2.5 py-0.5 font-semibold ${
          atRisk
            ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
            : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        }`}
      >
        {current}-day streak
      </span>
      <span className="text-zinc-500">
        {note}
        {bestText}
      </span>
    </p>
  );
}
