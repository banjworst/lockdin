"use client";

import { useActionState, useState, type ReactElement } from "react";
import { updateGroup, type UpdateGroupState } from "@/app/(app)/groups/[id]/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { GoalMode } from "@/lib/groups/constants";
import { GroupFields } from "./group-fields";

const INITIAL_STATE: UpdateGroupState = {};

interface EditGroupFormProps {
  group: { id: string; name: string; description: string; timezone: string; goalMode: GoalMode };
}

/** Admin-only form for a group's name, description, and goal mode. Collapsed until opened. */
export function EditGroupForm({ group }: EditGroupFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(updateGroup, INITIAL_STATE);
  const [isOpen, setIsOpen] = useState(false);
  // Close the form once a save succeeds. Comparing with the last result seen during
  // render is React's recommended alternative to setting state in an effect.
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
          Edit group
        </button>
        {state.notice ? (
          <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
            {state.notice}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <input type="hidden" name="groupId" value={group.id} />
      <FormAlert message={state.error} />
      <GroupFields
        state={state}
        initial={group}
        defaultTimezone={group.timezone}
        timezoneHint="Set when the group was created, so every week resets at the same moment. It can't be changed."
        isTimezoneLocked
      />
      <div className="flex gap-2">
        <SubmitButton isPending={isPending} pendingLabel="Saving…">
          Save changes
        </SubmitButton>
        <button type="button" onClick={() => setIsOpen(false)} className={buttonClass("quiet")}>
          Cancel
        </button>
      </div>
    </form>
  );
}
