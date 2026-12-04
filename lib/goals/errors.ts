import { RATE_LIMITED, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";

// Custom SQLSTATE codes raised by save_goal (supabase/migrations/*_create_goals.sql).
const GOAL_ERROR_MESSAGES: Record<string, string> = {
  LDGNF: "That goal no longer exists.",
  LDGRP: "You can only share a goal to groups you're in. Reload and try again.",
  [RATE_LIMITED]: RATE_LIMITED_MESSAGE,
};

export const GENERIC_GOAL_ERROR = "Could not save your goal. Please try again.";

export function goalErrorMessage(code: string | null | undefined): string {
  return (code && GOAL_ERROR_MESSAGES[code]) || GENERIC_GOAL_ERROR;
}

export function isKnownGoalError(code: string | null | undefined): boolean {
  return Boolean(code && code in GOAL_ERROR_MESSAGES);
}
