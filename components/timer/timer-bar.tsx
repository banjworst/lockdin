"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { timerAction, type TimerActionState } from "@/app/(app)/timer/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { floorToMinute } from "@/lib/goals/format";
import { formatClock, viewTimer, type TimerView } from "@/lib/timer/clock";
import { LOCK_IN_EVENT } from "@/lib/timer/lock-in-event";
import type { LoggableGoal, TimerState } from "@/lib/timer/queries";
import { useLiveProgress } from "./live-progress";
import { LockedInScreen } from "./locked-in-screen";
import { SessionCompleteSheet } from "./session-complete-sheet";
import { StatusPill } from "./status-pill";
import { StatusWash } from "./status-wash";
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

  // The full-screen Locked In view. Start opens it at once, while the start request is
  // still in flight (it never waits on the server); the goal comes from the picker until
  // the server's session arrives. It closes when you minimize it, or when an answer comes
  // back with no session (the start failed, or the session ended).
  const goalSelectRef = useRef<HTMLSelectElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [startingTitle, setStartingTitle] = useState<string | null>(null);
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (!state.timer.session) {
      setIsExpanded(false);
    }
  }
  // Going to another page (the nav stays usable above the view) minimizes it.
  const pathname = usePathname();
  const [seenPathname, setSeenPathname] = useState(pathname);
  if (pathname !== seenPathname) {
    setSeenPathname(pathname);
    setIsExpanded(false);
  }
  const minimize = useCallback(() => setIsExpanded(false), []);

  // The session-complete sheet, once per session you end yourself.
  const summary = state.summary ?? null;
  const [closedSummaryId, setClosedSummaryId] = useState<string | null>(null);
  const summarySessionId = summary?.sessionId ?? null;
  const closeSummary = useCallback(() => setClosedSummaryId(summarySessionId), [summarySessionId]);
  const showsSummary = summary !== null && !session && summary.sessionId !== closedSummaryId;
  function onStartClick(): void {
    const goalId = goalSelectRef.current?.value;
    setStartingTitle(goals.find((goal) => goal.id === goalId)?.title ?? null);
    setIsExpanded(true);
  }
  // The tab bar's Lock In button: open the running session, or ready the goal picker.
  const router = useRouter();
  const hasSession = session !== null;
  const hasGoals = goals.length > 0;
  useEffect(() => {
    function onLockIn(event: Event): void {
      event.preventDefault();
      if (hasSession) {
        setIsExpanded(true);
      } else if (hasGoals) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        goalSelectRef.current?.focus({ preventScroll: true });
      } else {
        router.push("/goals/new");
      }
    }
    window.addEventListener(LOCK_IN_EVENT, onLockIn);
    return () => window.removeEventListener(LOCK_IN_EVENT, onLockIn);
  }, [hasSession, hasGoals, router]);
  const isStarting = !session && isPending;
  const showsScreen = isExpanded && (session !== null || isStarting);
  const isRunning = session !== null && !isPaused;
  // A paused session reads as Off the Clock, the same as the server will record.
  const shownStatus = isPaused ? "off_the_clock" : status;

  return (
    <section
      aria-label="Timer"
      className={`border-b ${
        isRunning
          ? // Same emerald family as the Locked In pill, so a running session reads at a glance.
            "border-emerald-200 bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950"
          : // See-through, so the status wash behind it shows.
            "border-zinc-200/70 bg-white/40 dark:border-zinc-800/70 dark:bg-zinc-950/30"
      }`}
    >
      <StatusWash state={shownStatus} />
      <form action={formAction} className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-3 px-4 py-3">
        {session && view ? (
          // Phones: status and goal on one line, time and End session on the next, so the
          // goal name gets the full width. Wider screens: one row.
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            {/* Tapping the status and goal reopens the full-screen view. */}
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              aria-label={`Open full-screen timer for ${session.goalTitle}`}
              className="flex min-w-0 items-center gap-2 rounded-lg text-left sm:flex-1 sm:gap-3"
            >
              <StatusPill state={shownStatus} />
              <span className="truncate font-medium">{session.goalTitle}</span>
            </button>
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
              ref={goalSelectRef}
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
          <button
            type="submit"
            name="intent"
            value="start"
            disabled={isPending}
            onClick={onStartClick}
            className={buttonClass("primary", "md")}
          >
            Start
          </button>
        ) : null}

        {!session ? (
          <button
            type="submit"
            name="intent"
            value={status === "resting" ? "unrest" : "rest"}
            disabled={isPending}
            // Its own line on phones, so the goal picker keeps its width.
            className="basis-full text-left text-sm text-zinc-600 underline-offset-2 hover:underline sm:basis-auto dark:text-zinc-400"
          >
            {status === "resting" ? "End vacation mode" : "Set vacation mode"}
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

        {showsScreen ? (
          <LockedInScreen
            goalTitle={session?.goalTitle ?? startingTitle ?? "Your session"}
            clockLabel={view ? formatClock(view.elapsedSeconds) : formatClock(0)}
            isPaused={isPaused}
            isStarting={isStarting}
            onMinimize={minimize}
          />
        ) : null}

        {session && isPaused && view ? (
          <StillLockedInDialog elapsedLabel={formatClock(view.elapsedSeconds)} isPending={isPending} />
        ) : null}
      </form>
      {showsSummary ? <SessionCompleteSheet summary={summary} onClose={closeSummary} /> : null}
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
