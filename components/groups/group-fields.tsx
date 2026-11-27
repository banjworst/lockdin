import type { ReactElement } from "react";
import { TextField } from "@/components/ui/text-field";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import type { FormState } from "@/lib/auth/form-state";
import { GROUP_DESCRIPTION_MAX_LENGTH, GROUP_NAME_MAX_LENGTH } from "@/lib/groups/constants";

type GroupField = "name" | "description" | "timezone";

interface GroupFieldsProps {
  state: FormState<GroupField>;
  /** Starting values when editing an existing group. */
  initial?: { name: string; description: string; timezone: string };
  /** Fallback timezone for a new group: the creator's own. */
  defaultTimezone: string;
  timezoneHint: string;
}

/** Name, description, and timezone inputs shared by the create and edit forms. */
export function GroupFields({ state, initial, defaultTimezone, timezoneHint }: GroupFieldsProps): ReactElement {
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
      <TimezoneSelect
        defaultValue={state.values?.timezone}
        initialTimezone={initial?.timezone ?? defaultTimezone}
        hint={timezoneHint}
        error={state.fieldErrors?.timezone}
      />
    </>
  );
}
