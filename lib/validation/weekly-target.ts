import { toResult, type ValidationResult } from "./shared";

// Keep in sync with weekly_targets_range in supabase/migrations/*_streaks_and_targets.sql.
export const WEEKLY_TARGET_HOURS_MAX = 168;

export interface WeeklyTargetInput {
  /** Null clears the target. */
  targetHours: number | null;
}

/** Hours per week across all goals; blank clears it. Two decimal places, like goal targets. */
export function validateWeeklyTarget(raw: string): ValidationResult<WeeklyTargetInput> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return toResult<WeeklyTargetInput>({ targetHours: null }, {});
  }
  const hours = Number(trimmed);
  if (!Number.isFinite(hours) || hours <= 0) {
    return toResult<WeeklyTargetInput>({ targetHours: null }, { targetHours: "Enter a number of hours above 0, or leave it blank." });
  }
  if (hours > WEEKLY_TARGET_HOURS_MAX) {
    return toResult<WeeklyTargetInput>({ targetHours: null }, { targetHours: `A week has ${WEEKLY_TARGET_HOURS_MAX} hours.` });
  }
  return toResult<WeeklyTargetInput>({ targetHours: Math.round(hours * 100) / 100 }, {});
}
