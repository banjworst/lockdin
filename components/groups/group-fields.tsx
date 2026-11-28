import type { ReactElement } from "react";
import { TextField } from "@/components/ui/text-field";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import type { FormState } from "@/lib/auth/form-state";
import { GROUP_DESCRIPTION_MAX_LENGTH, GROUP_NAME_MAX_LENGTH, type GoalMode } from "@/lib/groups/constants";
import { timezoneLabel } from "@/lib/timezones";

type GroupField = "name" | "description" | "timezone" | "goalMode";

interface GroupFieldsProps {
  state: FormState<GroupField>;
  /** Starting values when editing an existing group. */
  initial?: { name: string; description: string; timezone: string; goalMode: GoalMode };
  /** Fallback timezone for a new group: the creator's own. */
  defaultTimezone: string;
  timezoneHint: string;
  /** Shows the timezone as text: it is set when the group is created and never changes. */
  isTimezoneLocked?: boolean;
}

/** Name, description, timezone, and goal mode inputs shared by the create and edit forms. */
export function GroupFields({
  state,
  initial,
  defaultTimezone,
  timezoneHint,
  isTimezoneLocked = false,
}: GroupFieldsProps): ReactElement {
  return (
    <>
      <TextField
        name="name"
        label="Group name"
        required
        maxLength={GROUP_NAME_MAX_LENGTH}
        placeholder="Cert Crew"
        defaultValue={state.values?.name ?? initial?.name}
        error={state.fieldErrors?.name}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="description" className="text-sm font-medium">
          Description <span className="font-normal text-zinc-500">(optional)</span>
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={GROUP_DESCRIPTION_MAX_LENGTH}
          defaultValue={state.values?.description ?? initial?.description}
          aria-invalid={Boolean(state.fieldErrors?.description)}
          aria-describedby={state.fieldErrors?.description ? "description-error" : undefined}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
        {state.fieldErrors?.description ? (
          <p id="description-error" className="text-sm text-red-600 dark:text-red-400">
            {state.fieldErrors.description}
          </p>
        ) : null}
      </div>
      {isTimezoneLocked ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">Timezone</p>
          <p>{timezoneLabel(initial?.timezone ?? defaultTimezone)}</p>
          <p className="text-sm text-zinc-500">{timezoneHint}</p>
        </div>
      ) : (
        <TimezoneSelect
          defaultValue={state.values?.timezone}
          initialTimezone={initial?.timezone ?? defaultTimezone}
          hint={timezoneHint}
          error={state.fieldErrors?.timezone}
        />
      )}
      <GoalModeField
        defaultValue={state.values?.goalMode ?? initial?.goalMode ?? "individual"}
        error={state.fieldErrors?.goalMode}
      />
    </>
  );
}

const GOAL_MODE_OPTIONS: { value: GoalMode; title: string; description: string }[] = [
  {
    value: "individual",
    title: "Individual goals",
    description: "Each member works toward their own goals. Everyone in the group can see them.",
  },
  {
    value: "common",
    title: "One common goal",
    description: "The whole group works toward one goal, and everyone's time counts toward it.",
  },
];

function GoalModeField({ defaultValue, error }: { defaultValue: string; error?: string }): ReactElement {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Goals in this group</legend>
      {GOAL_MODE_OPTIONS.map((option) => (
        <label key={option.value} className="flex items-start gap-2">
          <input
            type="radio"
            name="goalMode"
            value={option.value}
            defaultChecked={defaultValue === option.value}
            className="mt-1"
          />
          <span>
            <span className="font-medium">{option.title}</span>
            <span className="block text-sm text-zinc-500">{option.description}</span>
          </span>
        </label>
      ))}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </fieldset>
  );
}
