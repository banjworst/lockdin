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

/**
 * Returns the signed-in user, or redirects to /login.
 * getClaims verifies the JWT, unlike getSession, which trusts the cookie as-is.
 */
export async function requireUser(): Promise<AuthUser> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    redirect("/login");
  }
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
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

/** Returns the signed-in user and their profile. Sends users without a profile to onboarding. */
export async function requireProfile(): Promise<{ user: AuthUser; profile: Profile }> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) {
    redirect("/onboarding");
  }
  return { user, profile };
}
