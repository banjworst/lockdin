/**
 * Seconds a session can run without a check-in before it pauses and asks "Still Lockd In?".
 * Must match private.check_in_interval() in supabase/migrations/*_timer_sessions.sql,
 * which is what actually enforces it; the app uses this to show the pause on time.
 */
export const CHECK_IN_SECONDS = 2 * 60 * 60;

export const STATUS_STATES = ["locked_in", "off_the_clock", "resting"] as const;
export type StatusState = (typeof STATUS_STATES)[number];

/**
 * What people see. `resting` is the stored value (PRD: vacation or an extended break);
 * it is shown as "Vacation mode".
 */
export const STATUS_LABELS: Record<StatusState, string> = {
  locked_in: "Locked In",
  off_the_clock: "Off the Clock",
  resting: "Vacation mode",
};

/** Unknown or missing values read as Off the Clock, the same as having no status row. */
export function asStatusState(value: string | null | undefined): StatusState {
  return value === "locked_in" || value === "resting" ? value : "off_the_clock";
}
