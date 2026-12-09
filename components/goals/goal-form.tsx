"use client";

import { useActionState, useState, type ReactElement } from "react";
import { saveGoal, type GoalFormState } from "@/app/(app)/goals/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import {
  GOAL_TARGET_HOURS_MAX,
  GOAL_TITLE_MAX_LENGTH,
  parseVisibility,
  type GoalVisibility,
} from "@/lib/goals/constants";
import type { GoalMode } from "@/lib/groups/constants";

const INITIAL_STATE: GoalFormState = {};

interface GoalFormProps {
  /** The user's groups. Groups using a common goal cannot take personal goals. */
  groups: { id: string; name: string; goalMode: GoalMode }[];
  /** Present when editing an existing goal. */
  goal?: {
    id: string;
    title: string;
    targetHours: number | null;
    deadline: string | null;
    visibility: GoalVisibility;
    groupIds: string[];
  };
  /** "welcome": made during onboarding, which continues after saving. */
  after?: "welcome";
}

export function GoalForm({ groups, goal, after }: GoalFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(saveGoal, INITIAL_STATE);
  const values = state.values;
  // Groups stays selectable whenever the user has any group: a greyed-out radio is not
  // submitted, which would break saving a goal shared only to common-goal groups.
  const hasGroups = groups.length > 0;
  const hasIndividualGroups = groups.some((group) => group.goalMode === "individual");
  const startingVisibility: GoalVisibility = goal?.visibility ?? (hasGroups ? "groups" : "private");
  const [visibility, setVisibility] = useState<GoalVisibility>(
    parseVisibility(values?.visibility) ?? startingVisibility,
  );
  const checkedGroupIds = new Set(
    values?.groupIds !== undefined ? values.groupIds.split(",") : (goal?.groupIds ?? defaultGroupIds(groups)),
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {goal ? <input type="hidden" name="goalId" value={goal.id} /> : null}
      {after ? <input type="hidden" name="after" value={after} /> : null}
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
          description={
            !hasGroups
              ? "Join or create a group to share goals."
              : hasIndividualGroups
                ? "Members of the groups you pick."
                : "Your groups all use a common goal right now, so this won't show anywhere yet."
          }
          isDisabled={!hasGroups}
        />
        <VisibilityOption
          value="friends"
          checked={visibility === "friends"}
          onSelect={setVisibility}
          title="Friends"
          description={hasGroups ? "Your friends, plus members of any groups you pick." : "Your friends."}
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
      <fieldset hidden={visibility === "private" || !hasGroups} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">
          {visibility === "friends" ? "Also share to (optional)" : "Share to"}
        </legend>
        {groups.map((group) =>
          group.goalMode === "common" ? (
            <label key={group.id} className="flex items-center gap-2 text-zinc-500">
              <input type="checkbox" disabled checked={checkedGroupIds.has(group.id)} readOnly />
              {group.name} <span className="text-sm">(uses a common goal)</span>
              {/* Disabled boxes are not submitted; keep an earlier pick so switching the
                  group back to individual goals brings this goal back there. */}
              {checkedGroupIds.has(group.id) ? <input type="hidden" name="groupIds" value={group.id} /> : null}
            </label>
          ) : (
            <label key={group.id} className="flex items-center gap-2">
              <input type="checkbox" name="groupIds" value={group.id} defaultChecked={checkedGroupIds.has(group.id)} />
              {group.name}
            </label>
          ),
        )}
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

/**
 * A new goal starts shared to every group that takes personal goals, so the default
 * "Groups" visibility can be saved as is. Common-goal groups can't take one.
 */
function defaultGroupIds(groups: GoalFormProps["groups"]): string[] {
  return groups.filter((group) => group.goalMode === "individual").map((group) => group.id);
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
