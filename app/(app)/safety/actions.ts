"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { parseReactionKind } from "@/lib/reactions/constants";
import { parseReportReason, REPORT_DETAILS_MAX_LENGTH } from "@/lib/safety/constants";
import { isKnownSafetyError, safetyErrorMessage } from "@/lib/safety/errors";
import { createClient } from "@/lib/supabase/server";
import { isUuid, readString } from "@/lib/validation/shared";

// Reactions (PRD 4.9), and report and block for anything people post. The database
// functions check who may do what; these only validate input and map errors.

function logUnexpected(context: string, error: { code: string }): void {
  if (!isKnownSafetyError(error.code)) {
    console.error(`${context}: ${describeError(error)}`);
  }
}

export interface ReactionResult {
  error?: string;
  /** Whether the reaction is on after the toggle. */
  isOn?: boolean;
}

/** Adds the user's reaction to a session, or takes it back. */
export async function toggleReaction(sessionId: string, kind: string): Promise<ReactionResult> {
  await requireProfile();
  const parsed = parseReactionKind(kind);
  if (!isUuid(sessionId) || !parsed) {
    return { error: safetyErrorMessage(null) };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_reaction", { p_session_id: sessionId, p_kind: parsed });
  if (error) {
    logUnexpected("Toggling reaction failed", error);
    return { error: safetyErrorMessage(error.code) };
  }
  return { isOn: data };
}

export type ReportState = FormState<"reason" | "details">;

/** Reports a person, optionally about one of their sessions. */
export async function reportUser(_prev: ReportState, formData: FormData): Promise<ReportState> {
  await requireProfile();
  const userId = readString(formData, "userId");
  const sessionId = readString(formData, "sessionId");
  const reason = parseReportReason(readString(formData, "reason"));
  const details = readString(formData, "details").trim();
  if (!isUuid(userId) || (sessionId && !isUuid(sessionId))) {
    return { error: safetyErrorMessage(null) };
  }
  if (!reason) {
    return { fieldErrors: { reason: "Choose a reason." }, values: { details } };
  }
  if (details.length > REPORT_DETAILS_MAX_LENGTH) {
    return {
      fieldErrors: { details: `Use at most ${REPORT_DETAILS_MAX_LENGTH} characters.` },
      values: { reason, details },
    };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_user", {
    p_user_id: userId,
    p_reason: reason,
    ...(sessionId ? { p_session_id: sessionId } : {}),
    ...(details ? { p_details: details } : {}),
  });
  if (error) {
    logUnexpected("Reporting failed", error);
    return { error: safetyErrorMessage(error.code), values: { reason, details } };
  }
  return { notice: "Thanks. We'll review your report." };
}

export interface BlockResult {
  error?: string;
}

export async function blockUser(userId: string): Promise<BlockResult> {
  await requireProfile();
  if (!isUuid(userId)) {
    return { error: safetyErrorMessage(null) };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("block_user", { p_user_id: userId });
  if (error) {
    logUnexpected("Blocking failed", error);
    return { error: safetyErrorMessage(error.code) };
  }
  refresh();
  return {};
}

export async function unblockUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const userId = readString(formData, "userId");
  if (!isUuid(userId)) {
    return { error: safetyErrorMessage(null) };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("blocks").delete().eq("blocker_id", user.id).eq("blocked_id", userId);
  if (error) {
    console.error(`Unblocking failed: ${describeError(error)}`);
    return { error: safetyErrorMessage(null) };
  }
  refresh();
  return {};
}
