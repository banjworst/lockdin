"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { rememberPostSignupPath } from "@/lib/auth/post-auth-redirect";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { describeError } from "@/lib/errors";
import type { FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/supabase/server";
import { validateLogIn, validateSignUp } from "@/lib/validation/auth";
import { readString } from "@/lib/validation/shared";

type CredentialField = "email" | "password";
export type AuthFormState = FormState<CredentialField>;

const GENERIC_ERROR = "Something went wrong. Please try again.";

function friendlyAuthError(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Email or password is incorrect.";
    case "email_not_confirmed":
      return "Confirm your email first. Check your inbox for the link.";
    case "weak_password":
      return "Choose a stronger password.";
    case "over_email_send_rate_limit":
      return "We have sent too many emails recently. Wait a few minutes and try again. Already clicked a confirmation link? Just log in.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
    default:
      return GENERIC_ERROR;
  }
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const result = validateSignUp({
    email: readString(formData, "email"),
    password: readString(formData, "password"),
  });
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values: { email: readString(formData, "email") } };
  }

  // Browsers send Origin on form posts. It tells us whether we are on localhost,
  // a Vercel preview, or production, so the email link points back to the same site.
  const origin = (await headers()).get("origin");
  if (!origin) {
    return { error: GENERIC_ERROR, values: { email: result.value.email } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: result.value.email,
    password: result.value.password,
    options: { emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error) {
    console.error(`Sign-up failed: ${describeError(error)}`);
    return { error: friendlyAuthError(error), values: { email: result.value.email } };
  }

  // Come back to e.g. an invite link once onboarding is done, even via the email link.
  await rememberPostSignupPath(readString(formData, "next"));
  // With email confirmation turned off in Supabase, sign-up returns a session right away.
  redirect(data.session ? "/onboarding" : "/check-email");
}

export async function logIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const result = validateLogIn({
    email: readString(formData, "email"),
    password: readString(formData, "password"),
  });
  if (!result.isValid) {
    return { fieldErrors: result.fieldErrors, values: { email: readString(formData, "email") } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(result.value);
  if (error) {
    if (error.code !== "invalid_credentials") {
      console.error(`Log-in failed: ${describeError(error)}`);
    }
    return { error: friendlyAuthError(error), values: { email: result.value.email } };
  }

  redirect(safeNextPath(readString(formData, "next")) ?? "/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error(`Sign-out failed: ${describeError(error)}`);
    throw new Error("Could not sign out. Please try again.");
  }
  redirect("/login");
}
