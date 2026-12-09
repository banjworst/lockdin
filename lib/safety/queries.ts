import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export interface BlockedPerson {
  userId: string;
  /** Null if their profile is no longer visible to you (no shared group or connection). */
  displayName: string | null;
  username: string | null;
}

/** People the user has blocked, newest first. */
export async function listMyBlocks(userId: string): Promise<BlockedPerson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blocks")
    .select("blocked_id, created_at")
    .eq("blocker_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error(`Loading blocks failed: ${describeError(error)}`);
    throw new Error("Could not load blocked people. Please try again.");
  }
  if (data.length === 0) {
    return [];
  }
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, username")
    .in(
      "id",
      data.map((row) => row.blocked_id),
    );
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  return data.map((row) => {
    const profile = byId.get(row.blocked_id);
    return { userId: row.blocked_id, displayName: profile?.display_name ?? null, username: profile?.username ?? null };
  });
}

/** Whether the user has blocked `otherId`. */
export async function hasBlocked(userId: string, otherId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", userId)
    .eq("blocked_id", otherId)
    .maybeSingle();
  return data !== null;
}
