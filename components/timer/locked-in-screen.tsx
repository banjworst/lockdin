"use client";

import { useEffect, useRef, type ReactElement, type TouchEvent } from "react";
import { STATUS_LABELS } from "@/lib/timer/constants";

interface LockedInScreenProps {
  goalTitle: string;
  /** The running clock, e.g. "0:12:05". */
  clockLabel: string;
  isPaused: boolean;
  /** Start was pressed and the server hasn't confirmed yet: the clock holds at 0:00:00. */
  isStarting: boolean;
  onMinimize: () => void;
}

/** How far a downward swipe must travel to minimize, in pixels. */
const SWIPE_TO_MINIMIZE_PX = 90;

/**
 * The full-screen view shown every time a session starts. The lock drops in open, holds,
 * then slams shut (overshoot, a shake, and a flash and ring on impact); then the goal,
 * the timer, and the status settle in below it. Timings live in app/globals.css. With
 * reduced motion it all simply appears, already locked.
 *
 * It only displays what the timer bar gives it: the bar owns the session state. Never a
 * blocking modal: the top nav and tab bar stay above it and usable, and a tap anywhere,
 * a swipe down, Escape, or the chevron collapses it to the bar, where End session lives. The "Still Lockd In?" check-in sits above it (z-50 vs
 * z-40), so it works whether this is open or not.
 */
export function LockedInScreen({ goalTitle, clockLabel, isPaused, isStarting, onMinimize }: LockedInScreenProps): ReactElement {
  const minimizeRef = useRef<HTMLButtonElement>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    minimizeRef.current?.focus();
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onMinimize();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onMinimize]);

  function onTouchStart(event: TouchEvent): void {
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }

  function onTouchEnd(event: TouchEvent): void {
    const start = touchStartY.current;
    const end = event.changedTouches[0]?.clientY;
    touchStartY.current = null;
    if (start !== null && end !== undefined && end - start > SWIPE_TO_MINIMIZE_PX) {
      onMinimize();
    }
  }

  const still = "motion-reduce:animate-none";

  return (
    // Tap anywhere to minimize; the chevron button below is the keyboard and screen reader way.
    <div
      role="dialog"
      aria-label="Locked In"
      onClick={onMinimize}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="fixed inset-0 z-40 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] dark:bg-zinc-950"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgb(16_185_129/0.2)_0%,transparent_60%)]"
      />

      {/* Drop-in on the outer box, the shake on impact on the inner one (both use transform). */}
      <div className={`relative animate-lockin-drop ${still}`}>
        <div className={`relative flex size-[150px] items-center justify-center animate-lockin-shake ${still}`}>
          <span
            aria-hidden="true"
            className={`absolute size-[150px] rounded-full border-2 border-emerald-500 opacity-0 animate-lockin-ring ${still}`}
          />
          <span
            aria-hidden="true"
            className={`absolute size-[150px] rounded-full bg-emerald-500 opacity-0 animate-lockin-flash ${still}`}
          />
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="relative size-[120px] overflow-visible text-emerald-500 drop-shadow-[0_6px_18px_rgb(16_185_129/0.55)]"
          >
            <g style={{ transformOrigin: "7px 10px" }} className={`animate-lockin-shackle ${still}`}>
              <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
            </g>
            <rect x="5" y="10" width="14" height="10" rx="2.5" fill="currentColor" />
            <circle cx="12" cy="14.5" r="1.6" className="fill-white dark:fill-zinc-950" />
            <rect x="11.3" y="15.2" width="1.4" height="3" rx="0.7" className="fill-white dark:fill-zinc-950" />
          </svg>
        </div>
      </div>

      <h2
        style={{ animationDelay: "800ms" }}
        className={`relative mt-6 max-w-full truncate px-6 text-center text-xl font-semibold animate-fade-up ${still}`}
      >
        {goalTitle}
      </h2>

      <p
        style={{ animationDelay: "880ms" }}
        className={`relative mt-3 font-mono text-5xl font-semibold tracking-[0.02em] tabular-nums animate-fade-up sm:text-6xl ${still}`}
        aria-label={isStarting ? "Starting" : `Time logged: ${clockLabel}`}
      >
        {clockLabel}
      </p>
      <p style={{ animationDelay: "960ms" }} className={`relative mt-1.5 flex items-center gap-1.5 animate-fade-up ${still}`}>
        <span aria-hidden="true" className={`size-2 rounded-full ${isPaused ? "bg-amber-500" : "bg-emerald-500"}`} />
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          {isPaused ? `${STATUS_LABELS.off_the_clock} · Paused` : STATUS_LABELS.locked_in}
        </span>
      </p>

      <button
        ref={minimizeRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onMinimize();
        }}
        aria-label="Minimize"
        style={{ animationDelay: "1100ms" }}
        className={`absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6rem)] sm:bottom-[calc(env(safe-area-inset-bottom)+2.5rem)] mx-auto flex w-fit flex-col items-center gap-3 rounded-lg px-4 py-2 text-zinc-500 animate-fade-up ${still}`}
      >
        <svg viewBox="0 0 26 14" aria-hidden="true" className="h-3.5 w-6.5 opacity-60">
          <path d="M2 2 L13 12 L24 2" stroke="currentColor" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-xs">Swipe down or tap anywhere to minimize</span>
      </button>
    </div>
  );
}
