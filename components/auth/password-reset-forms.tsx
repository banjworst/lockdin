"use client";

import Link from "next/link";
import { useActionState, useState, type ReactElement } from "react";
import {
  requestPasswordReset,
  setNewPassword,
  type NewPasswordState,
  type ResetRequestState,
} from "@/app/(auth)/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/password";
import { PasswordChecklist } from "./password-checklist";

/** Asks for an email and sends a reset link to it. */
export function ForgotPasswordForm(): ReactElement {
  const [state, formAction, isPending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      {state.notice ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
          {state.notice}
        </p>
      ) : null}
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton isPending={isPending} pendingLabel="Sending…">
        Send reset link
      </SubmitButton>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          Log in
        </Link>
      </p>
    </form>
  );
}

/** Where the reset link lands, already signed in: choose the new password. */
export function NewPasswordForm(): ReactElement {
  const [state, formAction, isPending] = useActionState<NewPasswordState, FormData>(setNewPassword, {});
  const [password, setPassword] = useState("");
  return (
    <form action={formAction} onReset={() => setPassword("")} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <TextField
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        onChange={(event) => setPassword(event.target.value)}
        aria-describedby="password-rules"
        error={state.fieldErrors?.password}
      />
      <PasswordChecklist id="password-rules" password={password} />
      <SubmitButton isPending={isPending} pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
