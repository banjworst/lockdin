import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { calendarDate } from "./projection";
import { computeStreak, type Streak, type StreakDay } from "./streak";

// Both run as the signed-in user; row-level security limits them to the user's own rows.

/** The user's streak as of now, on their own calendar. */
export async function getMyStreak(timezone: string): Promise<Streak> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_streak_days");
  if (error) {
    console.error(`Failed to load streak: ${describeError(error)}`);
    throw new Error("Could not load your streak. Please try again.");
  }
  const days: StreakDay[] = data.flatMap((row) =>
    row.kind === "active" || row.kind === "resting" ? [{ day: row.day, kind: row.kind }] : [],
  );
  // After the query (which reads cookies), so the page is already dynamic here.
  return computeStreak(days, calendarDate(Date.now(), timezone));
}

/** The user's weekly hour target, or null if they haven't set one. */
export async function getMyWeeklyTargetHours(userId: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("weekly_targets").select("target_hours").eq("user_id", userId).maybeSingle();
  if (error) {
    console.error(`Failed to load weekly target: ${describeError(error)}`);
    throw new Error("Could not load your weekly target. Please try again.");
  }
  return data === null ? null : Number(data.target_hours);
}
