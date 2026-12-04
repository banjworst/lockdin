import { RATE_LIMITED, TIMER_RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";

// Custom SQLSTATE codes raised by the timer functions (supabase/migrations/*_timer_sessions.sql).
const TIMER_ERROR_MESSAGES: Record<string, string> = {
  LDACT: "You have a session in progress. End it first.",
  LDGOL: "You can't log time to that goal. Pick another one.",
  [RATE_LIMITED]: TIMER_RATE_LIMITED_MESSAGE,
};

export const GENERIC_TIMER_ERROR = "Something went wrong with the timer. Please try again.";

export function timerErrorMessage(code: string | null | undefined): string {
  return (code && TIMER_ERROR_MESSAGES[code]) || GENERIC_TIMER_ERROR;
}

export function isKnownTimerError(code: string | null | undefined): boolean {
  return Boolean(code && code in TIMER_ERROR_MESSAGES);
}
