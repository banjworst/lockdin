import type { ReactElement } from "react";
import { formatDuration, formatPercent, progressPercent } from "@/lib/goals/format";

interface WeeklyTargetRingProps {
  weekSeconds: number;
  targetSeconds: number;
}

const SIZE = 64;
const STROKE = 7;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** This week's time against the weekly target, as a ring (PRD 4.9, decision P3). */
export function WeeklyTargetRing({ weekSeconds, targetSeconds }: WeeklyTargetRingProps): ReactElement {
  const percent = progressPercent(weekSeconds, targetSeconds) ?? 0;
  const reached = percent >= 100;
  const label = `${formatDuration(weekSeconds)} of ${formatDuration(targetSeconds)} weekly target`;

  return (
    <div
      role="progressbar"
      aria-label="Weekly target"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={label}
      className="relative size-16 shrink-0"
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-16 -rotate-90" aria-hidden="true">
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-zinc-200 dark:stroke-zinc-800"
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none ${
            reached ? "stroke-emerald-500" : "stroke-emerald-600"
          }`}
          // A sliver of time still shows, like the progress bars.
          style={weekSeconds > 0 && percent < 2 ? { strokeDashoffset: CIRCUMFERENCE * 0.98 } : undefined}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">
        {reached ? "Done" : formatPercent(percent, weekSeconds)}
      </span>
    </div>
  );
}
