import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES: readonly EmailOtpType[] = ["email", "signup", "recovery", "email_change"];
const DEFAULT_NEXT = "/onboarding";
/** A password reset link signs the person in, then asks for the new password. */
const RECOVERY_NEXT = "/reset-password";
const FAILURE_PATH = "/login?error=confirm_failed";

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (EMAIL_OTP_TYPES as readonly string[]).includes(value);
}

/**
 * Where the confirmation email link lands. Supports both link styles Supabase can send:
 * - token_hash + type: works on any device (requires the custom email template)
 * - code: the default PKCE link; works only in the browser that signed up
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next")) ?? (type === "recovery" ? RECOVERY_NEXT : DEFAULT_NEXT);

  const supabase = await createClient();
  let failure: unknown = "confirmation link is missing its token";

  if (tokenHash && isEmailOtpType(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    failure = error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failure = error;
  }

  if (failure) {
    console.error(`Email confirmation failed: ${describeError(failure)}`);
    return NextResponse.redirect(new URL(FAILURE_PATH, request.url));
  }
  return NextResponse.redirect(new URL(next, request.url));
}
