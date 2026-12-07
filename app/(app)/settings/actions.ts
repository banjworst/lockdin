"use server";

import { refresh } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { AVATAR_BUCKET, isOwnAvatarPath } from "@/lib/avatars/paths";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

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
