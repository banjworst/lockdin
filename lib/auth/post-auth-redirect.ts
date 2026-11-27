import { cookies } from "next/headers";
import { safeNextPath } from "./safe-next-path";

// Remembers where a new user was headed (e.g. an invite link) across sign-up, email
// confirmation, and onboarding. A cookie survives the confirmation email round trip
// without adding query strings to the email link.
const COOKIE_NAME = "lockdin_after_signup";
const MAX_AGE_SECONDS = 60 * 60;

/** Saves a local path to return to after onboarding. Ignores anything unsafe. */
export async function rememberPostSignupPath(rawPath: string | null | undefined): Promise<void> {
  const path = safeNextPath(rawPath);
  if (!path) {
    return;
  }
  (await cookies()).set(COOKIE_NAME, path, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Returns the saved path (if any) and clears it. Only callable where cookies are writable. */
export async function takePostSignupPath(): Promise<string | null> {
  const store = await cookies();
  const path = safeNextPath(store.get(COOKIE_NAME)?.value);
  store.delete(COOKIE_NAME);
  return path;
}
