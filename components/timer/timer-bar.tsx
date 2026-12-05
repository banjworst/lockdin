"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useLayoutEffect, useState, type ReactElement } from "react";
import { timerAction, type TimerActionState } from "@/app/(app)/timer/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { floorToMinute } from "@/lib/goals/format";
import { formatClock, viewTimer, type TimerView } from "@/lib/timer/clock";
import type { LoggableGoal, TimerState } from "@/lib/timer/queries";
import { useLiveProgress } from "./live-progress";
import { StatusPill } from "./status-pill";
import { StillLockedInDialog } from "./still-locked-in-dialog";

interface TimerBarProps {
  initial: TimerState;
  goals: LoggableGoal[];
  lastGoalId: string | null;
}

const TICK_MS = 1000;
/** Wait before asking the server to record a pause, so it is not ahead of the server's clock. */
const SYNC_DELAY_MS = 1000;

/** Now, in milliseconds, ticking every second while `isTicking`. Starts from the server's clock. */
function useNow(serverNow: string, isTicking: boolean): number {
  const [nowMs, setNowMs] = useState(() => Date.parse(serverNow));
  useEffect(() => {
    if (!isTicking) {
      return;
    }
    const id = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [isTicking]);
  return nowMs;
}

function intentData(intent: string): FormData {
  const data = new FormData();
  data.set("intent", intent);
  return data;
}

/**
 * The timer: pick a goal and press Start; the same button ends the session. After 2
 * hours without a check-in, the session pauses and asks "Still Lockd In?".
 */
export function TimerBar({ initial, goals, lastGoalId }: TimerBarProps): ReactElement {
  const [state, formAction, isPending] = useActionState<TimerActionState, FormData>(timerAction, { timer: initial });
  const { session, status, serverNow } = state.timer;
  const nowMs = useNow(serverNow, session?.runningSince != null);
  const view: TimerView | null = session ? viewTimer(session, nowMs) : null;
  const isPaused = view?.phase === "paused";
  // The browser saw the 2-hour mark before the server recorded it.
  const needsSync = isPaused && session?.runningSince != null;

  // Progress bars include the open session, a minute at a time. A layout effect, so a bar
  // never paints the finished session twice (once from the server, once as live time).
  const { publish } = useLiveProgress();
  const liveGoalId = session?.goalId ?? null;
  const liveSeconds = view ? floorToMinute(view.elapsedSeconds) : 0;
  const ended = state.ended ?? null;
  useLayoutEffect(() => {
    publish({ live: liveGoalId ? { goalId: liveGoalId, elapsedSeconds: liveSeconds } : null, ended });
  }, [publish, liveGoalId, liveSeconds, ended]);

  useEffect(() => {
    if (!needsSync) {
      return;
    }
    const id = setTimeout(() => startTransition(() => formAction(intentData("sync"))), SYNC_DELAY_MS);
    return () => clearTimeout(id);
  }, [needsSync, serverNow, formAction]);

  // Coming back to the tab picks up changes made elsewhere (another tab, the settle job).
  useEffect(() => {
    function onVisible(): void {
      if (document.visibilityState === "visible") {
        startTransition(() => formAction(intentData("sync")));
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [formAction]);

  const defaultGoalId = goals.some((goal) => goal.id === lastGoalId) ? lastGoalId : goals[0]?.id;

  return (
    <section aria-label="Timer" className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <form action={formAction} className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-3 px-4 py-3">
        {session && view ? (
          // Phones: status and goal on one line, time and End session on the next, so the
          // goal name gets the full width. Wider screens: one row.
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="flex min-w-0 items-center gap-2 sm:flex-1 sm:gap-3">
              <StatusPill state={isPaused ? "off_the_clock" : status} />
              <span className="truncate font-medium">{session.goalTitle}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-baseline gap-2">
                <span
                  className="font-mono text-lg tabular-nums"
                  aria-label={`Time logged: ${formatClock(view.elapsedSeconds)}`}
                >
                  {formatClock(view.elapsedSeconds)}
                </span>
                {isPaused ? <span className="text-sm text-zinc-500">Paused</span> : null}
              </span>
              <button type="submit" name="intent" value="end" disabled={isPending} className={buttonClass("primary", "md")}>
                End session
              </button>
            </div>
          </div>
        ) : null}
        {session ? null : <StatusPill state={status} />}
        {session ? null : goals.length > 0 ? (
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="sr-only">Goal for this session</span>
            <select
              name="goalId"
              defaultValue={defaultGoalId ?? undefined}
              className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <GoalOptions goals={goals} />
            </select>
          </label>
        ) : (
          <p className="flex-1 text-sm text-zinc-600 dark:text-zinc-400">
            <Link href="/goals/new" className="font-medium underline">
              Create a goal
            </Link>{" "}
            to start a session.
          </p>
        )}

        {session ? null : goals.length > 0 ? (
          <button type="submit" name="intent" value="start" disabled={isPending} className={buttonClass("primary", "md")}>
            Start
          </button>
        ) : null}

        {!session ? (
          <button
            type="submit"
            name="intent"
            value={status === "resting" ? "unrest" : "rest"}
            disabled={isPending}
            className="text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
          >
            {status === "resting" ? "Stop resting" : "Set Resting"}
          </button>
        ) : null}

        {state.error ? (
          <p role="alert" className="w-full text-sm text-red-600 dark:text-red-400">
            {state.error}
          </p>
        ) : null}
        {state.notice ? (
          <p role="status" className="w-full text-sm text-zinc-600 dark:text-zinc-400">
            {state.notice}
          </p>
        ) : null}

        {session && isPaused && view ? (
          <StillLockedInDialog elapsedLabel={formatClock(view.elapsedSeconds)} isPending={isPending} />
        ) : null}
      </form>
    </section>
  );
}

function GoalOptions({ goals }: { goals: LoggableGoal[] }): ReactElement {
  const own = goals.filter((goal) => goal.groupName === null);
  const common = goals.filter((goal) => goal.groupName !== null);
  return (
    <>
      {own.length > 0 ? (
        <optgroup label="Your goals">
          {own.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.title}
            </option>
          ))}
        </optgroup>
      ) : null}
      {common.length > 0 ? (
        <optgroup label="Group goals">
          {common.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.title} · {goal.groupName}
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}
