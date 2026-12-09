import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_NOTIFICATION_SETTINGS, type NotificationSettings } from "./settings";

export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_settings")
    .select("friend_live, cheers, streak_reminder, quiet_start, quiet_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error(`Loading notification settings failed: ${describeError(error)}`);
    throw new Error("Could not load your notification settings. Please try again.");
  }
  if (!data) {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
  return {
    friendLive: data.friend_live,
    cheers: data.cheers,
    streakReminder: data.streak_reminder,
    quietStart: data.quiet_start,
    quietEnd: data.quiet_end,
  };
}

export interface MutedPerson {
  userId: string;
  displayName: string | null;
  username: string | null;
}

/** People whose "is Locked In" alerts the user turned off. */
export async function listMutes(userId: string): Promise<MutedPerson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_mutes")
    .select("muted_user_id, profiles!notification_mutes_muted_user_id_fkey(display_name, username)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error(`Loading mutes failed: ${describeError(error)}`);
    return [];
  }
  return data.map((row) => ({
    userId: row.muted_user_id,
    displayName: row.profiles?.display_name ?? null,
    username: row.profiles?.username ?? null,
  }));
}

export async function isMuted(userId: string, otherId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notification_mutes")
    .select("muted_user_id")
    .eq("user_id", userId)
    .eq("muted_user_id", otherId)
    .maybeSingle();
  return data !== null;
}
