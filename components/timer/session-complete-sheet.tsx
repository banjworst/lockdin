"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactElement } from "react";
import { ProgressBar } from "@/components/goals/progress-bar";
import { ProjectionLine } from "@/components/goals/projected-finish";
import { StreakBadge } from "@/components/goals/streak-badge";
import { WeeklyTargetRing } from "@/components/goals/weekly-target-ring";
import { ProofUploader } from "@/components/sessions/proof-uploader";
import { buttonClass } from "@/components/ui/button-styles";
import { formatDuration } from "@/lib/goals/format";
import type { SessionCompleteSummary } from "@/lib/sessions/complete";
import { PushPrompt } from "@/components/notifications/push-prompt";

interface SessionCompleteSheetProps {
  summary: SessionCompleteSummary;
  onClose: () => void;
}

/**
 * Shown when you end a session: what it added, where the goal stands, the streak, the
 * week, and an optional proof photo (PRD 3 step 4, 4.6). A bottom sheet on phones and a
 * card on larger screens. Done, Escape, or a tap outside closes it.
 */
export function SessionCompleteSheet({ summary, onClose }: SessionCompleteSheetProps): ReactElement {
  const doneRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    doneRef.current?.focus();
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const subject = summary.groupName === null ? "you" : "group";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-complete-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md animate-sheet-up flex-col gap-5 overflow-y-auto rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl motion-reduce:animate-none sm:rounded-3xl sm:pb-6 dark:bg-zinc-900"
      >
        <div aria-hidden="true" className="mx-auto -mt-2 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden dark:bg-zinc-700" />
        <header className="flex flex-col gap-1">
          <h2 id="session-complete-title" className="text-sm font-medium text-zinc-500">
            Session complete
          </h2>
          <p className="text-3xl font-semibold tabular-nums">+{formatDuration(summary.addedSeconds)}</p>
          <p className="text-zinc-600 dark:text-zinc-400">
            on {summary.goalTitle}
            {summary.groupName ? <span className="text-zinc-500"> · {summary.groupName}</span> : null}
          </p>
        </header>

        <section aria-label="Goal progress" className="flex flex-col gap-2">
          <ProgressBar
            goalId={summary.goalId}
            loggedSeconds={summary.goalLoggedSeconds}
            targetHours={summary.goalTargetHours}
          />
          <ProjectionLine projection={summary.projection} subject={subject} />
        </section>

        <StreakBadge streak={summary.streak} />

        <section aria-label="This week" className="flex items-center gap-4">
          {summary.weeklyTargetSeconds !== null ? (
            <WeeklyTargetRing weekSeconds={summary.weekSeconds} targetSeconds={summary.weeklyTargetSeconds} />
          ) : null}
          <div>
            <p className="font-mono text-lg tabular-nums">{formatDuration(summary.weekSeconds)} this week</p>
            {summary.weeklyTargetSeconds !== null ? (
              <p className="text-sm text-zinc-500">
                {summary.weekSeconds >= summary.weeklyTargetSeconds
                  ? "Weekly target reached"
                  : `${formatDuration(summary.weeklyTargetSeconds - summary.weekSeconds)} to go this week`}
              </p>
            ) : null}
          </div>
        </section>

        <section aria-label="Proof photo" className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <ProofUploader userId={summary.userId} sessionId={summary.sessionId} photoUrl={null} />
        </section>

        {/* Asks once per browser, after a session rather than at sign-up. */}
        <PushPrompt />

        <div className="flex items-center justify-between gap-3">
          <Link href={`/sessions/${summary.sessionId}`} onClick={onClose} className="text-sm text-zinc-600 underline dark:text-zinc-400">
            Session details
          </Link>
          <button ref={doneRef} type="button" onClick={onClose} className={buttonClass("primary", "md")}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
