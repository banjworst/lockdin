"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState, type ReactElement } from "react";
import { logIn, signUp, type AuthFormState } from "@/app/(auth)/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/password";
import { PasswordChecklist } from "./password-checklist";

type AuthMode = "login" | "signup";

const COPY: Record<AuthMode, { submit: string; pending: string; switchText: string; switchLink: string; switchHref: string }> = {
  login: {
    submit: "Log in",
    pending: "Logging in…",
    switchText: "New to LockdIn?",
    switchLink: "Create an account",
    switchHref: "/signup",
  },
  signup: {
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
};

// Errors that other pages send here through the URL, e.g. a failed email link.
const URL_ERRORS: Record<string, string> = {
  confirm_failed: "That confirmation link is invalid or has expired. Log in or sign up again.",
  session_expired: "Your session ended because that account no longer exists. Log in or create an account.",
};

const INITIAL_STATE: AuthFormState = {};

interface AuthFormProps {
  mode: AuthMode;
}

export function AuthForm({ mode }: AuthFormProps): ReactElement {
  const action = mode === "login" ? logIn : signUp;
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  // Only drives the sign-up checklist; the form still submits the input's own value.
  const [password, setPassword] = useState("");
  const isSignUp = mode === "signup";
  const searchParams = useSearchParams();
  const copy = COPY[mode];
  const urlError = URL_ERRORS[searchParams.get("error") ?? ""];
  // Keep ?next= (e.g. an invite link) when switching between log in and sign up.
  const nextParam = searchParams.get("next") ?? "";
  const switchHref = nextParam ? `${copy.switchHref}?next=${encodeURIComponent(nextParam)}` : copy.switchHref;

  return (
    // React resets the form after each submit; keep the checklist in step with the empty input.
    <form action={formAction} onReset={() => setPassword("")} className="flex flex-col gap-4">
      <FormAlert message={state.error ?? urlError} />
      <input type="hidden" name="next" value={nextParam} />
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <TextField
        name="password"
        label="Password"
        type="password"
        autoComplete={isSignUp ? "new-password" : "current-password"}
        required
        minLength={isSignUp ? PASSWORD_MIN_LENGTH : undefined}
        maxLength={PASSWORD_MAX_LENGTH}
        onChange={isSignUp ? (event) => setPassword(event.target.value) : undefined}
        aria-describedby={isSignUp ? "password-rules" : undefined}
        error={state.fieldErrors?.password}
      />
      {isSignUp ? <PasswordChecklist id="password-rules" password={password} /> : null}
      <SubmitButton isPending={isPending} pendingLabel={copy.pending}>
        {copy.submit}
      </SubmitButton>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {copy.switchText}{" "}
        <Link href={switchHref} className="font-medium text-zinc-900 underline dark:text-zinc-100">
          {copy.switchLink}
        </Link>
      </p>
    </form>
  );
}
