"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { AVATAR_BUCKET, isOwnAvatarPath } from "@/lib/avatars/paths";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { validatePasswordChange } from "@/lib/validation/auth";
import { validateProfileSettings } from "@/lib/validation/profile";
import { validateWeeklyTarget } from "@/lib/validation/weekly-target";
import { removeAllProofsOf } from "@/lib/proofs/storage";
import { readString } from "@/lib/validation/shared";

export interface AvatarActionResult {
  error?: string;
}

const SAVE_FAILED = "Could not save your photo. Please try again.";
const REMOVE_FAILED = "Could not remove your photo. Please try again.";

/**
 * Points the profile at a photo the browser just uploaded to the user's own folder,
 * then deletes the photo it replaces. Storage row-level security already confined the
 * upload to that folder; the path is checked again so the profile can't name anything else.
 */
export async function saveAvatar(path: string): Promise<AvatarActionResult> {
  const { user } = await requireProfile();
  if (!isOwnAvatarPath(user.id, path)) {
    return { error: SAVE_FAILED };
  }
  const supabase = await createClient();
  const previous = await currentAvatarPath(user.id);
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id);
  if (error) {
    console.error(`Saving avatar failed: ${describeError(error)}`);
    return { error: SAVE_FAILED };
  }
  if (previous && previous !== path) {
    await removeFile(previous);
  }
  refresh();
  return {};
}

/** Back to initials: clears the profile's photo and deletes the file. */
export async function removeAvatar(): Promise<AvatarActionResult> {
  const { user } = await requireProfile();
  const supabase = await createClient();
  const previous = await currentAvatarPath(user.id);
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", user.id);
  if (error) {
    console.error(`Removing avatar failed: ${describeError(error)}`);
    return { error: REMOVE_FAILED };
  }
  if (previous) {
    await removeFile(previous);
  }
  refresh();
  return {};
}

/** Deletes an upload that was never saved to the profile (e.g. saving it failed). */
export async function discardUpload(path: string): Promise<void> {
  const { user } = await requireProfile();
  if (isOwnAvatarPath(user.id, path) && path !== (await currentAvatarPath(user.id))) {
    await removeFile(path);
  }
}

async function currentAvatarPath(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("avatar_path").eq("id", userId).maybeSingle();
  return data?.avatar_path ?? null;
}

/** A leftover file only costs storage, so a failed delete is logged, not shown. */
async function removeFile(path: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
  if (error) {
    console.error(`Deleting old avatar ${path} failed: ${describeError(error)}`);
  }
}

// ---------------------------------------------------------------------------
// Profile: display name and timezone (PRD 4.1 "manual override")
// ---------------------------------------------------------------------------

export type ProfileSettingsState = FormState<"displayName" | "timezone">;

export async function updateProfile(_prev: ProfileSettingsState, formData: FormData): Promise<ProfileSettingsState> {
  const { user } = await requireProfile();
  const values = { displayName: readString(formData, "displayName"), timezone: readString(formData, "timezone") };
  const result = validateProfileSettings(values);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: result.value.displayName, timezone: result.value.timezone })
    .eq("id", user.id);
  if (error) {
    console.error(`Saving profile settings failed: ${describeError(error)}`);
    return { error: "Could not save your profile. Please try again.", values };
  }
  refresh();
  return { notice: "Profile saved.", values: result.value };
}

// ---------------------------------------------------------------------------
// Weekly target: hours per week across all goals (PRD 4.9, decision P3)
// ---------------------------------------------------------------------------

export type WeeklyTargetState = FormState<"targetHours">;

export async function updateWeeklyTarget(_prev: WeeklyTargetState, formData: FormData): Promise<WeeklyTargetState> {
  const { user } = await requireProfile();
  const raw = readString(formData, "targetHours");
  const result = validateWeeklyTarget(raw);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values: { targetHours: raw } };
  }
  const supabase = await createClient();
  const { targetHours } = result.value;
  const { error } =
    targetHours === null
      ? await supabase.from("weekly_targets").delete().eq("user_id", user.id)
      : await supabase
          .from("weekly_targets")
          .upsert({ user_id: user.id, target_hours: targetHours, updated_at: new Date().toISOString() });
  if (error) {
    console.error(`Saving weekly target failed: ${describeError(error)}`);
    return { error: "Could not save your weekly target. Please try again.", values: { targetHours: raw } };
  }
  refresh();
  return {
    notice: targetHours === null ? "Weekly target removed." : "Weekly target saved.",
    values: { targetHours: targetHours === null ? "" : String(targetHours) },
  };
}

// ---------------------------------------------------------------------------
// Security: change password
// ---------------------------------------------------------------------------

export type PasswordChangeState = FormState<"currentPassword" | "newPassword">;

export async function changePassword(_prev: PasswordChangeState, formData: FormData): Promise<PasswordChangeState> {
  const { user } = await requireProfile();
  const result = validatePasswordChange({
    currentPassword: readString(formData, "currentPassword"),
    newPassword: readString(formData, "newPassword"),
  });
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors };
  }
  if (!user.email) {
    return { error: "Your account has no email address, so its password can't be changed here." };
  }

  const supabase = await createClient();
  // Checking the current password first means a borrowed, signed-in phone can't lock
  // the owner out of their account.
  const { error: checkError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: result.value.currentPassword,
  });
  if (checkError) {
    if (checkError.code === "invalid_credentials") {
      return { fieldErrors: { currentPassword: "That isn't your current password." } };
    }
    console.error(`Checking current password failed: ${describeError(checkError)}`);
    return { error: passwordErrorMessage(checkError.code) };
  }

  const { error } = await supabase.auth.updateUser({ password: result.value.newPassword });
  if (error) {
    console.error(`Changing password failed: ${describeError(error)}`);
    return { error: passwordErrorMessage(error.code) };
  }
  return { notice: "Password changed." };
}

function passwordErrorMessage(code: string | undefined): string {
  switch (code) {
    case "same_password":
      return "Choose a password different from your current one.";
    case "weak_password":
      return "Choose a stronger password.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
    default:
      return "Could not change your password. Please try again.";
  }
}

// ---------------------------------------------------------------------------
// Danger zone: delete the account and everything in it (PRD 4.1, 5)
// ---------------------------------------------------------------------------

export type DeleteAccountState = FormState<"confirmUsername">;

const DELETE_FAILED = "Could not delete your account. Nothing was deleted. Please try again.";

export async function deleteAccount(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const { user, profile } = await requireProfile();
  const typed = readString(formData, "confirmUsername").trim().toLowerCase();
  if (typed !== profile.username) {
    return { fieldErrors: { confirmUsername: `Type ${profile.username} to confirm.` } };
  }

  const supabase = await createClient();
  // Photos first: Storage refuses SQL deletes, so the database can't remove them itself.
  const { data: files, error: listError } = await supabase.storage.from(AVATAR_BUCKET).list(user.id, { limit: 1000 });
  if (listError) {
    console.error(`Listing photos for account deletion failed: ${describeError(listError)}`);
    return { error: DELETE_FAILED };
  }
  if (files.length > 0) {
    const { error: removeError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .remove(files.map((file) => `${user.id}/${file.name}`));
    if (removeError) {
      console.error(`Removing photos for account deletion failed: ${describeError(removeError)}`);
      return { error: DELETE_FAILED };
    }
  }

  if (!(await removeAllProofsOf(user.id))) {
    return { error: DELETE_FAILED };
  }

  // Deletes the auth user; everything else of theirs goes with it (see the migration).
  const { error } = await supabase.rpc("delete_own_account", { p_username: typed });
  if (error) {
    console.error(`Account deletion failed: ${describeError(error)}`);
    return { error: DELETE_FAILED };
  }

  // The account is gone; clear this browser's session cookies. Errors here don't matter.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/login?notice=account_deleted");
}
