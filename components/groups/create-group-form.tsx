"use client";

import { useActionState, type ReactElement } from "react";
import { createGroup, type CreateGroupState } from "@/app/(app)/groups/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { GroupFields } from "./group-fields";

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
      <GroupFields
        state={state}
        defaultTimezone={ownTimezone}
        timezoneHint="The weekly leaderboard resets Monday at midnight in this timezone. It can't be changed later."
      />
      <SubmitButton isPending={isPending} pendingLabel="Creating…">
        Create group
      </SubmitButton>
    </form>
  );
}
