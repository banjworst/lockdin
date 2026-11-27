"use client";

import { useActionState, useState, type ReactElement } from "react";
import { saveGoal, type GoalFormState } from "@/app/(app)/goals/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { GOAL_TARGET_HOURS_MAX, GOAL_TITLE_MAX_LENGTH, type GoalVisibility } from "@/lib/goals/constants";

const INITIAL_STATE: GoalFormState = {};

interface GoalFormProps {
  /** The user's groups, offered for sharing. */
  groups: { id: string; name: string }[];
  /** Present when editing an existing goal. */
  goal?: {
    id: string;
    title: string;
    targetHours: number | null;
    deadline: string | null;
    visibility: GoalVisibility;
    groupIds: string[];
  };
}

export function GoalForm({ groups, goal }: GoalFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(saveGoal, INITIAL_STATE);
  const values = state.values;
  const hasGroups = groups.length > 0;
  const startingVisibility: GoalVisibility = goal?.visibility ?? (hasGroups ? "groups" : "private");
  const [visibility, setVisibility] = useState<GoalVisibility>(
    values?.visibility === "private" || values?.visibility === "groups" ? values.visibility : startingVisibility,
  );
  const checkedGroupIds = new Set(values?.groupIds !== undefined ? values.groupIds.split(",") : (goal?.groupIds ?? []));

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {goal ? <input type="hidden" name="goalId" value={goal.id} /> : null}
      <FormAlert message={state.error} />
      <TextField
        name="title"
        label="Goal"
        required
        maxLength={GOAL_TITLE_MAX_LENGTH}
        placeholder="Security+, Half Marathon…"
        defaultValue={values?.title ?? goal?.title}
        error={state.fieldErrors?.title}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="targetHours"
          label="Target hours (optional)"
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

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Who can see it</legend>
        <VisibilityOption
          value="groups"
          checked={visibility === "groups"}
          onSelect={setVisibility}
          title="Groups"
          description={hasGroups ? "Members of the groups you pick." : "Join or create a group to share goals."}
          isDisabled={!hasGroups}
        />
        <VisibilityOption
          value="private"
          checked={visibility === "private"}
          onSelect={setVisibility}
          title="Private"
          description="Only you."
        />
        {state.fieldErrors?.visibility ? (
          <p className="text-sm text-red-600 dark:text-red-400">{state.fieldErrors.visibility}</p>
        ) : null}
      </fieldset>

      {/* Hidden, not removed, while private: picks are kept and come back if shared again. */}
      <fieldset hidden={visibility !== "groups"} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Share to</legend>
        {groups.map((group) => (
          <label key={group.id} className="flex items-center gap-2">
            <input type="checkbox" name="groupIds" value={group.id} defaultChecked={checkedGroupIds.has(group.id)} />
            {group.name}
          </label>
        ))}
        {state.fieldErrors?.groupIds ? (
          <p className="text-sm text-red-600 dark:text-red-400">{state.fieldErrors.groupIds}</p>
        ) : null}
      </fieldset>

      <SubmitButton isPending={isPending} pendingLabel="Saving…">
        {goal ? "Save changes" : "Create goal"}
      </SubmitButton>
    </form>
  );
}

interface VisibilityOptionProps {
  value: GoalVisibility;
  checked: boolean;
  onSelect: (value: GoalVisibility) => void;
  title: string;
  description: string;
  isDisabled?: boolean;
}

function VisibilityOption({ value, checked, onSelect, title, description, isDisabled }: VisibilityOptionProps): ReactElement {
  return (
    <label className={`flex items-start gap-2 ${isDisabled ? "opacity-60" : ""}`}>
      <input
        type="radio"
        name="visibility"
        value={value}
        checked={checked}
        disabled={isDisabled}
        onChange={() => onSelect(value)}
        className="mt-1"
      />
      <span>
        <span className="font-medium">{title}</span>
        <span className="block text-sm text-zinc-500">{description}</span>
      </span>
    </label>
  );
}
