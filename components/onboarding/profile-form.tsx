"use client";

import { useActionState, type ReactElement } from "react";
import { createProfile, type ProfileFormState } from "@/app/onboarding/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/validation/profile";
import { TimezoneSelect } from "@/components/ui/timezone-select";

const INITIAL_STATE: ProfileFormState = {};

interface ProfileFormProps {
  /** Where to go after saving, e.g. back to an invite link. */
  nextPath?: string;
}

export function ProfileForm({ nextPath }: ProfileFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(createProfile, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
      <FormAlert message={state.error} />
      <TextField
        name="username"
        label="Username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        minLength={3}
        maxLength={20}
        pattern="[A-Za-z0-9_]{3,20}"
        hint="3-20 letters, numbers, or underscores. Friends use it to invite you."
        defaultValue={state.values?.username}
        error={state.fieldErrors?.username}
      />
      <TextField
        name="displayName"
        label="Display name"
        autoComplete="name"
        required
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        defaultValue={state.values?.displayName}
        error={state.fieldErrors?.displayName}
      />
      <TimezoneSelect defaultValue={state.values?.timezone} error={state.fieldErrors?.timezone} />
      <SubmitButton isPending={isPending} pendingLabel="Saving…">
        Continue
      </SubmitButton>
    </form>
  );
}
