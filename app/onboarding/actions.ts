"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/form-state";
import { takePostSignupPath } from "@/lib/auth/post-auth-redirect";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { requireUser } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { validateProfile } from "@/lib/validation/profile";
import { readString } from "@/lib/validation/shared";

type ProfileField = "username" | "displayName" | "timezone";
export type ProfileFormState = FormState<ProfileField>;

const UNIQUE_VIOLATION = "23505";
const USERNAME_CONSTRAINT = "profiles_username_key";

export async function createProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  // Server Actions are public endpoints, so verify the user here, not just on the page.
  const user = await requireUser();

  const values = {
    username: readString(formData, "username"),
    displayName: readString(formData, "displayName"),
    timezone: readString(formData, "timezone"),
  };
  const result = validateProfile(values);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").insert({
    id: user.id,
    username: result.value.username,
    display_name: result.value.displayName,
    timezone: result.value.timezone,
  });

  if (error?.code === UNIQUE_VIOLATION && error.message.includes(USERNAME_CONSTRAINT)) {
    return { fieldErrors: { username: "That username is taken. Try another." }, values };
  }
  // Any other unique violation means this user already has a profile.
  if (error && error.code !== UNIQUE_VIOLATION) {
    console.error(`Profile creation failed for user ${user.id}: ${describeError(error)}`);
    return { error: "Could not save your profile. Please try again.", values };
  }

  // Prefer an explicit ?next= (e.g. from an invite link), then one saved at sign-up.
  const savedPath = await takePostSignupPath();
  // Otherwise, onboarding goes on to a first goal and then groups and friends.
  redirect(safeNextPath(readString(formData, "next")) ?? savedPath ?? "/welcome");
}
