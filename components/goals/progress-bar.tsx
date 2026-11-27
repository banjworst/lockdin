import type { ReactElement } from "react";
import { formatHours, progressPercent } from "@/lib/goals/format";

interface ProgressBarProps {
  loggedHours: number;
  targetHours: number | null;
}

/** Hours logged against the target (PRD 4.3). Without a target, shows hours only. */
export function ProgressBar({ loggedHours, targetHours }: ProgressBarProps): ReactElement {
  const percent = progressPercent(loggedHours, targetHours);
  const label =
    targetHours === null ? `${formatHours(loggedHours)} logged` : `${formatHours(loggedHours)} of ${formatHours(targetHours)}`;

  return (
    <div className="flex flex-col gap-1">
      {percent !== null ? (
        <div
          role="progressbar"
          aria-label="Progress toward target"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
        >
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      <p className="text-sm text-zinc-500">
        {label}
        {percent !== null ? ` · ${percent}%` : ""}
      </p>
    </div>
  );
}
