"use server";

import { refresh } from "next/cache";
import { redirectFresh } from "@/lib/actions/navigate-fresh";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { INVALID_REQUEST, NOT_ALLOWED, errorState, readUuid } from "@/lib/groups/action-helpers";
import { createClient } from "@/lib/supabase/server";
import { validateGroup } from "@/lib/validation/group";
import { readString } from "@/lib/validation/shared";

// Server Actions are public endpoints: each one checks the user itself, and the
// database's row-level security has the final say on what is allowed.

type GroupField = "name" | "description" | "timezone" | "goalMode";
export type CreateGroupState = FormState<GroupField>;

export async function createGroup(_prev: CreateGroupState, formData: FormData): Promise<CreateGroupState> {
  await requireProfile();
  const values = {
    name: readString(formData, "name"),
    description: readString(formData, "description"),
    timezone: readString(formData, "timezone"),
    goalMode: readString(formData, "goalMode"),
  };
  const result = validateGroup(values);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }

  const supabase = await createClient();
  const { name, description, timezone, goalMode } = result.value;
  const { data, error } = await supabase
    .from("groups")
    .insert({ name, description, timezone, goal_mode: goalMode })
    .select("id")
    .single();
  if (error) {
    return { ...errorState("Group creation failed", error), values };
  }
  redirectFresh(`/groups/${data.id}`);
}

export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const inviteId = readUuid(formData, "inviteId");
  if (!inviteId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data: groupId, error } = await supabase.rpc("accept_group_invite", { p_invite_id: inviteId });
  if (error) {
    return errorState("Accepting invite failed", error);
  }
  redirectFresh(`/groups/${groupId}`);
}

export async function declineInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const inviteId = readUuid(formData, "inviteId");
  if (!inviteId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("group_invites").delete().eq("id", inviteId).select("id");
  if (error) {
    return errorState("Declining invite failed", error);
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  refresh();
  return {};
}

export async function joinWithLink(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const token = readString(formData, "token");
  if (!token) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data: groupId, error } = await supabase.rpc("join_group_with_link", { p_token: token });
  if (error) {
    return errorState("Joining with link failed", error);
  }
  redirectFresh(`/groups/${groupId}`);
}
