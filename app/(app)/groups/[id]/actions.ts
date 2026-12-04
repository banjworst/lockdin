"use server";

import { refresh } from "next/cache";
import { redirectFresh } from "@/lib/actions/navigate-fresh";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { INVALID_REQUEST, NOT_ALLOWED, errorState, readUuid } from "@/lib/groups/action-helpers";
import { createClient } from "@/lib/supabase/server";
import { describeError } from "@/lib/errors";
import { goalErrorMessage } from "@/lib/goals/errors";
import { UNKNOWN_USERNAME_MESSAGE } from "@/lib/groups/errors";
import { validateGoalDetails } from "@/lib/validation/goal";
import { validateGroupUpdate, validateInviteUsername } from "@/lib/validation/group";
import { readString } from "@/lib/validation/shared";

// Actions on a single group. Each checks the user; row-level security and the
// database functions decide whether that user is allowed (e.g. admin-only actions).

export type InviteState = FormState<"username">;
export type CommonGoalState = FormState<"title" | "targetHours" | "deadline">;

/** Sets or edits the group's common goal (admins only; the database checks). */
export async function saveCommonGoal(_prev: CommonGoalState, formData: FormData): Promise<CommonGoalState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }
  const values = {
    title: readString(formData, "title"),
    targetHours: readString(formData, "targetHours"),
    deadline: readString(formData, "deadline"),
  };
  const result = validateGoalDetails(values);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_group_goal", {
    p_group_id: groupId,
    p_title: result.value.title,
    p_target_hours: result.value.targetHours ?? undefined,
    p_deadline: result.value.deadline ?? undefined,
  });
  if (error) {
    return { ...errorState("Saving common goal failed", error), values };
  }
  refresh();
  return { notice: "Common goal saved." };
}

export async function deleteCommonGoal(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  const goalId = readUuid(formData, "goalId");
  if (!groupId || !goalId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .delete()
    .eq("id", goalId)
    .eq("group_id", groupId)
    .select("id");
  if (error) {
    console.error(`Removing common goal failed: ${describeError(error)}`);
    return { error: goalErrorMessage(error.code) };
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

// The timezone can't change after creation, so it is never read from the form.
export type UpdateGroupState = FormState<"name" | "description" | "timezone" | "goalMode">;

export async function updateGroup(_prev: UpdateGroupState, formData: FormData): Promise<UpdateGroupState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }
  const values = {
    name: readString(formData, "name"),
    description: readString(formData, "description"),
    goalMode: readString(formData, "goalMode"),
  };
  const result = validateGroupUpdate(values);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }

  const supabase = await createClient();
  const { name, description, goalMode } = result.value;
  const { data, error } = await supabase
    .from("groups")
    .update({ name, description, goal_mode: goalMode })
    .eq("id", groupId)
    .select("id");
  if (error) {
    return { ...errorState("Updating group failed", error), values };
  }
  // Row-level security returns no rows when the caller is not an admin.
  if (data.length === 0) {
    return { ...NOT_ALLOWED, values };
  }
  refresh();
  return { notice: "Group updated." };
}

export async function inviteByUsername(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  const rawUsername = readString(formData, "username");
  if (!groupId) {
    return INVALID_REQUEST;
  }
  const result = validateInviteUsername(rawUsername);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values: { username: rawUsername } };
  }

  const supabase = await createClient();
  const { data: inviteId, error } = await supabase.rpc("invite_to_group", {
    p_group_id: groupId,
    p_username: result.value.username,
  });
  if (error) {
    return { ...errorState("Invite failed", error), values: { username: rawUsername } };
  }
  if (inviteId === null) {
    return { error: UNKNOWN_USERNAME_MESSAGE, values: { username: rawUsername } };
  }
  refresh();
  return { notice: `Invite sent to @${result.value.username}.` };
}

export async function cancelInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const inviteId = readUuid(formData, "inviteId");
  if (!inviteId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("group_invites").delete().eq("id", inviteId).select("id");
  if (error) {
    return errorState("Cancelling invite failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

export async function resetInviteLink(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_group_invite_link", { p_group_id: groupId });
  if (error) {
    return errorState("Resetting invite link failed", error);
  }
  refresh();
  return {};
}

export async function disableInviteLink(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_invite_links")
    .delete()
    .eq("group_id", groupId)
    .select("group_id");
  if (error) {
    return errorState("Turning off invite link failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

export async function setMemberRole(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  const userId = readUuid(formData, "userId");
  const role = readString(formData, "role");
  if (!groupId || !userId || (role !== "admin" && role !== "member")) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_members")
    .update({ role })
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    return errorState("Changing role failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const groupId = readUuid(formData, "groupId");
  const userId = readUuid(formData, "userId");
  if (!groupId || !userId || userId === user.id) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    return errorState("Removing member failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

export async function leaveGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .select("user_id");
  if (error) {
    return errorState("Leaving group failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  redirectFresh("/groups");
}

export async function deleteGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("groups").delete().eq("id", groupId).select("id");
  if (error) {
    return errorState("Deleting group failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  redirectFresh("/groups");
}

export async function dismissAdminNotice(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const groupId = readUuid(formData, "groupId");
  if (!groupId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_admin_handoff_notice", { p_group_id: groupId });
  if (error) {
    return errorState("Dismissing notice failed", error);
  }
  refresh();
  return {};
}
