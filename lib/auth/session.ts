import { redirect } from "next/navigation";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export interface AuthUser {
  id: string;
  email: string | null;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  timezone: string;
}

interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  timezone: string;
}

function toProfile(row: ProfileRow): Profile {
  return { id: row.id, username: row.username, displayName: row.display_name, timezone: row.timezone };
}

// Ends a session whose account no longer exists, then shows the login form.
const SESSION_EXPIRED_PATH = "/auth/session-expired";

/**
 * Returns the signed-in user, or null if nobody is signed in.
 * getClaims verifies the JWT's signature locally (fast, no network call), unlike
 * getSession, which trusts the cookie as-is.
 */
export async function getOptionalUser(): Promise<AuthUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    return null;
  }
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
}

/** Returns the signed-in user, or redirects to /login. */
export async function requireUser(): Promise<AuthUser> {
  const user = await getOptionalUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * A signed token stays valid until it expires, even if the account was deleted in the
 * meantime. When a signed-in user has no profile, ask the Auth server (one network
 * call) whether the account still exists, and end the stale session if it does not.
 * Without this, a deleted account's session would loop into onboarding instead of
 * letting the person log in.
 */
export async function requireExistingAccount(): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    redirect(SESSION_EXPIRED_PATH);
  }
}

/** Loads a profile the current user is allowed to see (RLS decides), or null if none. */
export async function getProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, timezone")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (error) {
    console.error(`Failed to load profile for user ${userId}: ${describeError(error)}`);
    throw new Error("Could not load your profile. Please try again.");
  }
  return data ? toProfile(data) : null;
}

/**
 * Returns the signed-in user and their profile. Sends users without a profile to
 * onboarding (carrying nextPath, so they return here afterwards).
 */
export async function requireProfile(nextPath?: string): Promise<{ user: AuthUser; profile: Profile }> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) {
    await requireExistingAccount();
    redirect(nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : "/onboarding");
  }
  return { user, profile };
}
