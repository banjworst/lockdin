"use client";

import { useActionState, type ReactElement } from "react";
import { createGroup, type CreateGroupState } from "@/app/(app)/groups/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { GROUP_DESCRIPTION_MAX_LENGTH, GROUP_NAME_MAX_LENGTH } from "@/lib/groups/constants";

const INITIAL_STATE: CreateGroupState = {};

interface CreateGroupFormProps {
  /** The creator's own timezone, the default for the group (PRD 4.7). */
  ownTimezone: string;
}

export function CreateGroupForm({ ownTimezone }: CreateGroupFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(createGroup, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <TextField
        name="name"
        label="Group name"
        required
        maxLength={GROUP_NAME_MAX_LENGTH}
        placeholder="Cert Crew"
        defaultValue={state.values?.name}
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
          defaultValue={state.values?.description}
          aria-invalid={Boolean(state.fieldErrors?.description)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
        {state.fieldErrors?.description ? (
          <p className="text-sm text-red-600 dark:text-red-400">{state.fieldErrors.description}</p>
        ) : null}
      </div>
      <TimezoneSelect
        defaultValue={state.values?.timezone}
        initialTimezone={ownTimezone}
        hint="The weekly leaderboard resets Monday at midnight in this timezone."
        error={state.fieldErrors?.timezone}
      />
      <SubmitButton isPending={isPending} pendingLabel="Creating…">
        Create group
      </SubmitButton>
    </form>
  );
}
