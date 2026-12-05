import type { ReactElement } from "react";
import { STATUS_LABELS, type StatusState } from "@/lib/timer/constants";

const STATUS_STYLES: Record<StatusState, string> = {
  locked_in: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  off_the_clock: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  resting: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

const DOT_STYLES: Record<StatusState, string> = {
  locked_in: "bg-emerald-500",
  off_the_clock: "bg-zinc-400",
  resting: "bg-amber-500",
};

interface StatusPillProps {
  state: StatusState;
  /** Shown after the label, e.g. how long they've been Locked In: "Locked In · 12m". */
  detail?: string;
}

/** A status badge: Locked In, Off the Clock, or Resting. */
export function StatusPill({ state, detail }: StatusPillProps): ReactElement {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[state]}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${DOT_STYLES[state]}`} />
      {STATUS_LABELS[state]}
      {detail ? <span className="tabular-nums"> · {detail}</span> : null}
    </span>
  );
}
