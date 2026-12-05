"use client";

import type { ReactElement } from "react";
import { useLiveProgress } from "@/components/timer/live-progress";
import { formatDuration, formatPercent, hoursToSeconds, progressPercent } from "@/lib/goals/format";

interface ProgressBarProps {
  goalId: string;
  /** Time from finished sessions, as the server last read it. */
  loggedSeconds: number;
  targetHours: number | null;
}

/** Keeps any logged time visible as a sliver, so even a few seconds registers. */
const SLIVER = "0.25rem";

/**
 * Time logged against the target (PRD 4.3). Without a target, shows time logged only.
 * Includes the user's running session on this goal, a minute at a time, and when a
 * session ends, fills in the segment it added.
 */
export function ProgressBar({ goalId, loggedSeconds, targetHours }: ProgressBarProps): ReactElement {
  const { live, ended } = useLiveProgress();
  const liveSeconds = live?.goalId === goalId ? live.elapsedSeconds : 0;
  const totalSeconds = loggedSeconds + liveSeconds;
  // Only once the server's total includes the finished session; otherwise skip the fill.
  const addedSeconds =
    ended?.goalId === goalId && ended.addedSeconds > 0 && ended.addedSeconds <= loggedSeconds ? ended.addedSeconds : 0;

  const targetSeconds = targetHours === null ? null : hoursToSeconds(targetHours);
  const percent = progressPercent(totalSeconds, targetSeconds);
  const basePercent = progressPercent(totalSeconds - addedSeconds, targetSeconds);
  const label =
    targetSeconds === null
      ? `${formatDuration(totalSeconds)} logged · No target`
      : `${formatDuration(totalSeconds)} of ${formatDuration(targetSeconds)}`;

  return (
    <div className="flex flex-col gap-1">
      {percent !== null && basePercent !== null ? (
        <div
          role="progressbar"
          aria-label="Progress toward target"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={formatPercent(percent, totalSeconds)}
          className="relative h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-emerald-600"
            style={{
              width: `${basePercent}%`,
              minWidth: totalSeconds - addedSeconds > 0 ? SLIVER : undefined,
            }}
          />
          {addedSeconds > 0 ? (
            // Keyed by session so a new end replays the fill.
            <div
              key={ended?.sessionId}
              data-testid="progress-added"
              className="absolute inset-y-0 origin-left animate-progress-fill rounded-full bg-emerald-400 motion-reduce:animate-none"
              style={{ left: `${basePercent}%`, width: `${percent - basePercent}%`, minWidth: SLIVER }}
            />
          ) : null}
        </div>
      ) : null}
      <p className="text-sm text-zinc-500">
        {label}
        {percent !== null ? ` · ${formatPercent(percent, totalSeconds)}` : ""}
      </p>
    </div>
  );
}
