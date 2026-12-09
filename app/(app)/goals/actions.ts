"use server";

import { redirectFresh } from "@/lib/actions/navigate-fresh";
import type { FormState } from "@/lib/auth/form-state";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { goalErrorMessage, isKnownGoalError } from "@/lib/goals/errors";
import { INVALID_REQUEST, NOT_ALLOWED, readUuid } from "@/lib/groups/action-helpers";
import { removeProofFiles } from "@/lib/proofs/storage";
import { createClient } from "@/lib/supabase/server";
import { validateGoal } from "@/lib/validation/goal";
import { readString } from "@/lib/validation/shared";

type GoalField = "title" | "targetHours" | "deadline" | "visibility" | "groupIds";
export type GoalFormState = FormState<GoalField>;

function readGroupIds(formData: FormData): string[] {
  return formData.getAll("groupIds").filter((value): value is string => typeof value === "string");
}

/** Creates a goal (no goalId field) or updates one, including which groups it is shared to. */
export async function saveGoal(_prev: GoalFormState, formData: FormData): Promise<GoalFormState> {
  await requireProfile();
  const rawGoalId = readString(formData, "goalId");
  const goalId = rawGoalId ? readUuid(formData, "goalId") : null;
  if (rawGoalId && !goalId) {
    return INVALID_REQUEST;
  }

  const raw = {
    title: readString(formData, "title"),
    targetHours: readString(formData, "targetHours"),
    deadline: readString(formData, "deadline"),
    visibility: readString(formData, "visibility"),
    groupIds: readGroupIds(formData),
  };
  const values = { ...raw, groupIds: raw.groupIds.join(",") };
  const result = validateGoal(raw);
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_goal", {
    p_title: result.value.title,
    p_visibility: result.value.visibility,
    p_group_ids: result.value.groupIds,
    p_target_hours: result.value.targetHours ?? undefined,
    p_deadline: result.value.deadline ?? undefined,
    p_goal_id: goalId ?? undefined,
  });
  if (error) {
    if (!isKnownGoalError(error.code)) {
      console.error(`Saving goal failed: ${describeError(error)}`);
    }
    return { error: goalErrorMessage(error.code), values };
  }
  // The first goal, made during onboarding, moves on to its last step.
  redirectFresh(readString(formData, "after") === "welcome" ? "/welcome/together" : "/goals");
}

export async function deleteGoal(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const goalId = readUuid(formData, "goalId");
  if (!goalId) {
    return INVALID_REQUEST;
  }

  const supabase = await createClient();
  // The goal's sessions go with it; Storage can't be cleared from SQL, so note their photos first.
  const { data: photos } = await supabase
    .from("sessions")
    .select("photo_path")
    .eq("goal_id", goalId)
    .eq("user_id", user.id)
    .not("photo_path", "is", null);
  const { data, error } = await supabase.from("goals").delete().eq("id", goalId).select("id");
  if (error) {
    console.error(`Deleting goal failed: ${describeError(error)}`);
    return { error: goalErrorMessage(error.code) };
  }
  if (data.length === 0) {
    return NOT_ALLOWED;
  }
  await removeProofFiles((photos ?? []).flatMap((row) => (row.photo_path ? [row.photo_path] : [])));
  redirectFresh("/goals");
}
