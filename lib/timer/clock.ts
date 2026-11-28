import { CHECK_IN_SECONDS } from "./constants";

/** The user's open session as stored by the database (timestamps are UTC ISO strings). */
export interface OpenSession {
  id: string;
  goalId: string;
  goalTitle: string;
  startedAt: string;
  /** Set while running: when the current running stretch began. */
  runningSince: string | null;
  /** Set while paused at a "Still Lockd In?" check-in. */
  pausedAt: string | null;
  /** Seconds from finished running stretches. */
  durationSeconds: number;
}

export interface TimerView {
  phase: "running" | "paused";
  /** Seconds that count toward the goal so far. */
  elapsedSeconds: number;
  /** Seconds until the next check-in pause, or null while paused. */
  secondsUntilCheckIn: number | null;
}

/**
 * What the timer shows at a given moment. Mirrors the database's check-in rule, so the
 * pause appears on time even before the server records it: a stretch that reaches
 * CHECK_IN_SECONDS counts exactly that much and the session reads as paused.
 */
export function viewTimer(session: OpenSession, nowMs: number): TimerView {
  if (session.runningSince === null) {
    return { phase: "paused", elapsedSeconds: session.durationSeconds, secondsUntilCheckIn: null };
  }
  const stretchSeconds = Math.max(0, Math.floor((nowMs - Date.parse(session.runningSince)) / 1000));
  if (stretchSeconds >= CHECK_IN_SECONDS) {
    return {
      phase: "paused",
      elapsedSeconds: session.durationSeconds + CHECK_IN_SECONDS,
      secondsUntilCheckIn: null,
    };
  }
  return {
    phase: "running",
    elapsedSeconds: session.durationSeconds + stretchSeconds,
    secondsUntilCheckIn: CHECK_IN_SECONDS - stretchSeconds,
  };
}

/** "0:00:05", "1:23:45": hours, minutes, and seconds of a running clock. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
