"use client";

import { useActionState, useState, type ReactElement } from "react";
import {
  changePassword,
  deleteAccount,
  updateProfile,
  updateWeeklyTarget,
  type DeleteAccountState,
  type PasswordChangeState,
  type ProfileSettingsState,
  type WeeklyTargetState,
} from "@/app/(app)/settings/actions";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { buttonClass } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/password";
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/validation/profile";
import { WEEKLY_TARGET_HOURS_MAX } from "@/lib/validation/weekly-target";

function Notice({ message }: { message?: string }): ReactElement {
  return (
    <p role="status" className={message ? "text-sm text-emerald-700 dark:text-emerald-400" : "sr-only"}>
      {message ?? ""}
    </p>
  );
}

/** Display name and timezone. The timezone starts at what's saved, not the device's. */
export function ProfileSettingsForm({ displayName, timezone }: { displayName: string; timezone: string }): ReactElement {
  const [state, formAction, isPending] = useActionState<ProfileSettingsState, FormData>(updateProfile, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <TextField
        name="displayName"
        label="Display name"
        required
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        autoComplete="name"
        defaultValue={state.values?.displayName ?? displayName}
        error={state.fieldErrors?.displayName}
      />
      <TimezoneSelect
        defaultValue={state.values?.timezone}
        initialTimezone={timezone}
        hint="Your weeks and history use this. Groups keep their own timezone."
        error={state.fieldErrors?.timezone}
      />
      <div className="flex items-center gap-3">
        <SubmitButton isPending={isPending} pendingLabel="Saving…">
          Save profile
        </SubmitButton>
        <Notice message={state.notice} />
      </div>
    </form>
  );
}

/** Hours per week across all goals, shown as a ring on Home. Blank removes it. */
export function WeeklyTargetForm({ targetHours }: { targetHours: number | null }): ReactElement {
  const [state, formAction, isPending] = useActionState<WeeklyTargetState, FormData>(updateWeeklyTarget, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <TextField
        name="targetHours"
        label="Hours per week (optional)"
        type="number"
        inputMode="decimal"
        min={0.01}
        max={WEEKLY_TARGET_HOURS_MAX}
        step={0.01}
        defaultValue={state.values?.targetHours ?? (targetHours === null ? "" : String(targetHours))}
        hint="Across all your goals. Leave blank for no target."
        error={state.fieldErrors?.targetHours}
      />
      <div className="flex items-center gap-3">
        <SubmitButton isPending={isPending} pendingLabel="Saving…">
          Save target
        </SubmitButton>
        <Notice message={state.notice} />
      </div>
    </form>
  );
}

export function PasswordChangeForm(): ReactElement {
  const [state, formAction, isPending] = useActionState<PasswordChangeState, FormData>(changePassword, {});
  const [newPassword, setNewPassword] = useState("");
  return (
    // React clears the form after each submit; keep the checklist in step.
    <form action={formAction} onReset={() => setNewPassword("")} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <TextField
        name="currentPassword"
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={PASSWORD_MAX_LENGTH}
        error={state.fieldErrors?.currentPassword}
      />
      <TextField
        name="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        onChange={(event) => setNewPassword(event.target.value)}
        aria-describedby="new-password-rules"
        error={state.fieldErrors?.newPassword}
      />
      <PasswordChecklist id="new-password-rules" password={newPassword} />
      <div className="flex items-center gap-3">
        <SubmitButton isPending={isPending} pendingLabel="Changing…">
          Change password
        </SubmitButton>
        <Notice message={state.notice} />
      </div>
    </form>
  );
}

/**
 * Deletes the account. Two deliberate steps: open the form, then type your username,
 * which also keeps the button disabled until it matches.
 */
export function DeleteAccountForm({ username }: { username: string }): ReactElement {
  const [state, formAction, isPending] = useActionState<DeleteAccountState, FormData>(deleteAccount, {});
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === username;

  if (!isOpen) {
    return (
      <div>
        <button type="button" onClick={() => setIsOpen(true)} className={buttonClass("danger", "md")}>
          Delete account…
        </button>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-xl border border-red-300 p-4 dark:border-red-900">
      <FormAlert message={state.error} />
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        This permanently deletes your profile, photo, goals, sessions, and friends, and removes you from your groups.
        Groups you belong to keep going without you. This can&apos;t be undone.
      </p>
      <TextField
        name="confirmUsername"
        label={`Type ${username} to confirm`}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        onChange={(event) => setTyped(event.target.value)}
        error={state.fieldErrors?.confirmUsername}
      />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={!matches || isPending} className={buttonClass("danger", "md")}>
          {isPending ? "Deleting…" : "Delete my account"}
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setTyped("");
          }}
          className={buttonClass("secondary", "md")}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
