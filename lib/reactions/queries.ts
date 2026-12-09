import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { summarizeReactions, type ReactionSummary } from "./constants";

// Read as the viewer: row-level security shows reactions on sessions they can see, minus
// people they blocked.

/** Reactions on the given sessions, by session id. Sessions with none are absent. */
export async function getReactions(sessionIds: readonly string[], viewerId: string): Promise<Map<string, ReactionSummary>> {
  if (sessionIds.length === 0) {
    return new Map();
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reactions")
    .select("session_id, user_id, kind, profiles(display_name)")
    .in("session_id", [...new Set(sessionIds)])
    .order("created_at");
  if (error) {
    // Reactions are extra: a failure shows none rather than breaking the page.
    console.error(`Loading reactions failed: ${describeError(error)}`);
    return new Map();
  }
  return summarizeReactions(
    data.map((row) => ({
      sessionId: row.session_id,
      userId: row.user_id,
      // Someone who can see the session but whose profile you can't (a friend of theirs).
      displayName: row.profiles?.display_name ?? "Someone",
      kind: row.kind,
    })),
    viewerId,
  );
}
