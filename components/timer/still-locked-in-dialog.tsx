"use client";

import { useEffect, type ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";

interface StillLockedInDialogProps {
  /** Time counted so far, e.g. "2:00:00". */
  elapsedLabel: string;
  isPending: boolean;
}

const PAUSED_TITLE = "Still Lockd In? · LockdIn";

/**
 * The 2-hour check-in. Rendered inside the timer form, so its buttons post the
 * resume or end intent. Time stopped counting when this appeared.
 */
export function StillLockedInDialog({ elapsedLabel, isPending }: StillLockedInDialogProps): ReactElement {
  // Flag it in the tab title too, for someone working in another tab.
  useEffect(() => {
    const previous = document.title;
    document.title = PAUSED_TITLE;
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="still-locked-in-title"
        aria-describedby="still-locked-in-text"
        className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900"
      >
        <h2 id="still-locked-in-title" className="text-xl font-semibold">
          Still Lockd In?
        </h2>
        <p id="still-locked-in-text" className="text-zinc-600 dark:text-zinc-400">
          Your timer paused after 2 hours. {elapsedLabel} is saved so far, and the clock waits for your answer.
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="submit"
            name="intent"
            value="resume"
            disabled={isPending}
            autoFocus
            className={buttonClass("primary", "md")}
          >
            Yes, still Lockd In
          </button>
          <button type="submit" name="intent" value="end" disabled={isPending} className={buttonClass("secondary", "md")}>
            No, end session
          </button>
        </div>
      </div>
    </div>
  );
}
