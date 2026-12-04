"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { GENERIC_FRIEND_ERROR, friendErrorMessage, isKnownFriendError } from "@/lib/friends/errors";
import { readUuid } from "@/lib/groups/action-helpers";
import { UNKNOWN_USERNAME_MESSAGE } from "@/lib/groups/errors";
import { createClient } from "@/lib/supabase/server";
import { validateInviteUsername } from "@/lib/validation/group";
import { readString } from "@/lib/validation/shared";

// Friend requests (connections). Row-level security limits each action to the caller's
// own connections: only the recipient can accept, and either person can remove one.

export type FriendRequestState = FormState<"username">;

const INVALID_REQUEST: FormState = { error: GENERIC_FRIEND_ERROR };
const GONE: FormState = { error: "That request is no longer available." };

/** Sends a friend request by username, or accepts theirs if they already asked. */
export async function sendFriendRequest(_prev: FriendRequestState, formData: FormData): Promise<FriendRequestState> {
  await requireProfile();
  const rawUsername = readString(formData, "username");
  const result = validateInviteUsername(rawUsername);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values: { username: rawUsername } };
  }

  const supabase = await createClient();
  const { data: connectionId, error } = await supabase.rpc("send_connection_request", {
    p_username: result.value.username,
  });
  if (error) {
    if (!isKnownFriendError(error.code)) {
      console.error(`Friend request failed: ${describeError(error)}`);
    }
    return { error: friendErrorMessage(error.code), values: { username: rawUsername } };
  }
  if (connectionId === null) {
    return { error: UNKNOWN_USERNAME_MESSAGE, values: { username: rawUsername } };
  }
  // If they had already asked, sending accepted their request instead.
  const { data: connection } = await supabase.from("connections").select("status").eq("id", connectionId).maybeSingle();
  refresh();
  return connection?.status === "accepted"
    ? { notice: `You and @${result.value.username} are now friends.` }
    : { notice: `Request sent to @${result.value.username}.` };
}

export async function acceptFriendRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const connectionId = readUuid(formData, "connectionId");
  if (!connectionId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("connections")
    .update({ status: "accepted" })
    .eq("id", connectionId)
    .select("id");
  if (error) {
    console.error(`Accepting friend request failed: ${describeError(error)}`);
    return INVALID_REQUEST;
  }
  if (data.length === 0) {
    return GONE;
  }
  refresh();
  return {};
}

/** Declines or cancels a request, or unfriends: all three delete the connection. */
export async function removeConnection(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const connectionId = readUuid(formData, "connectionId");
  if (!connectionId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("connections").delete().eq("id", connectionId).select("id");
  if (error) {
    console.error(`Removing connection failed: ${describeError(error)}`);
    return INVALID_REQUEST;
  }
  if (data.length === 0) {
    return GONE;
  }
  refresh();
  return {};
}
