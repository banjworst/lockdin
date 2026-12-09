"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { parseHour } from "@/lib/notifications/settings";
import { createClient } from "@/lib/supabase/server";
import { isUuid, readString } from "@/lib/validation/shared";

// Notification preferences and per-person mutes (supabase/migrations/*_notifications.sql).

export type NotificationSettingsState = FormState<"quietStart" | "quietEnd">;

export async function updateNotificationSettings(
  _prev: NotificationSettingsState,
  formData: FormData,
): Promise<NotificationSettingsState> {
  const { user } = await requireProfile();
  const quietStart = parseHour(readString(formData, "quietStart"));
  const quietEnd = parseHour(readString(formData, "quietEnd"));
  if (quietStart === null || quietEnd === null) {
    return { error: "Choose the hours quiet time starts and ends." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("notification_settings").upsert({
    user_id: user.id,
    friend_live: formData.get("friendLive") === "on",
    cheers: formData.get("cheers") === "on",
    streak_reminder: formData.get("streakReminder") === "on",
    quiet_start: quietStart,
    quiet_end: quietEnd,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error(`Saving notification settings failed: ${describeError(error)}`);
    return { error: "Could not save your notification settings. Please try again." };
  }
  refresh();
  return { notice: "Notification settings saved." };
}

export interface MuteResult {
  error?: string;
}

/** Turns "is Locked In" alerts from one person off (`muted`) or back on. */
export async function setMuted(otherUserId: string, muted: boolean): Promise<MuteResult> {
  const { user } = await requireProfile();
  if (!isUuid(otherUserId) || otherUserId === user.id) {
    return { error: "Something went wrong. Please try again." };
  }
  const supabase = await createClient();
  const { error } = muted
    ? // Insert-or-nothing: only insert is granted on this table.
      await supabase
        .from("notification_mutes")
        .upsert({ user_id: user.id, muted_user_id: otherUserId }, { ignoreDuplicates: true })
    : await supabase.from("notification_mutes").delete().eq("user_id", user.id).eq("muted_user_id", otherUserId);
  if (error) {
    console.error(`Changing mute failed: ${describeError(error)}`);
    return { error: "Could not change that. Please try again." };
  }
  refresh();
  return {};
}

export async function unmute(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await setMuted(readString(formData, "userId"), false);
  return result.error ? { error: result.error } : {};
}
