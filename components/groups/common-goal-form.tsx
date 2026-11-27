"use client";

import { useActionState, useState, type ReactElement } from "react";
import { saveCommonGoal, type CommonGoalState } from "@/app/(app)/groups/[id]/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { GOAL_TARGET_HOURS_MAX, GOAL_TITLE_MAX_LENGTH } from "@/lib/goals/constants";

const INITIAL_STATE: CommonGoalState = {};

interface CommonGoalFormProps {
  groupId: string;
  goal: { title: string; targetHours: number | null; deadline: string | null } | null;
}

/** Admin form to set or edit the group's common goal. Collapsed until opened. */
export function CommonGoalForm({ groupId, goal }: CommonGoalFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(saveCommonGoal, INITIAL_STATE);
  const [isOpen, setIsOpen] = useState(false);
  // Close after a successful save (React's alternative to setting state in an effect).
  const [lastState, setLastState] = useState(state);
  if (state !== lastState) {
    setLastState(state);
    if (state.notice) {
      setIsOpen(false);
    }
  }

  if (!isOpen) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setIsOpen(true)} className={buttonClass("secondary", "sm")}>
          {goal ? "Edit common goal" : "Set common goal"}
        </button>
        {state.notice ? (
          <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
            {state.notice}
          </p>
        ) : null}
      </div>
    );
  }

  const values = state.values;
  return (
    <form action={formAction} className="flex w-full flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <input type="hidden" name="groupId" value={groupId} />
      <FormAlert message={state.error} />
      <TextField
        name="title"
        label="Common goal"
        required
        maxLength={GOAL_TITLE_MAX_LENGTH}
        placeholder="Security+ as a team"
        defaultValue={values?.title ?? goal?.title}
        error={state.fieldErrors?.title}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="targetHours"
          label="Group target hours (optional)"
          type="number"
          inputMode="decimal"
          min="0"
          max={GOAL_TARGET_HOURS_MAX}
          step="any"
          defaultValue={values?.targetHours ?? goal?.targetHours?.toString() ?? ""}
          error={state.fieldErrors?.targetHours}
        />
        <TextField
          name="deadline"
          label="Deadline (optional)"
          type="date"
          defaultValue={values?.deadline ?? goal?.deadline ?? ""}
          error={state.fieldErrors?.deadline}
        />
      </div>
      <div className="flex gap-2">
        <SubmitButton isPending={isPending} pendingLabel="Saving…">
          Save common goal
        </SubmitButton>
        <button type="button" onClick={() => setIsOpen(false)} className={buttonClass("quiet")}>
          Cancel
        </button>
      </div>
    </form>
  );
}
