import { describeError } from "@/lib/errors";
import { getProofUrls } from "@/lib/proofs/storage";
import { EMPTY_REACTIONS, type ReactionSummary } from "@/lib/reactions/constants";
import { getReactions } from "@/lib/reactions/queries";
import type { SessionCursor } from "@/lib/sessions/format";
import { createClient } from "@/lib/supabase/server";

// The activity feed (activity_feed in supabase/migrations/*_activity_feed.sql): finished
// sessions newest first, with any proof photo the viewer may see and the session's cheers.

export const FEED_PAGE_SIZE = 20;

export interface FeedItem {
  sessionId: string;
  userId: string;
  displayName: string;
  username: string;
  goalTitle: string;
  /** Set for a group's common goal. */
  groupName: string | null;
  endedAt: string;
  durationSeconds: number;
  /** Signed link to the proof photo, if there is one the viewer may see. */
  photoUrl: string | null;
  reactions: ReactionSummary;
  isMine: boolean;
}

export interface FeedPage {
  items: FeedItem[];
  /** Where the next page starts (by end time), or null on the last page. */
  next: SessionCursor | null;
  loadedAtMs: number;
}

/**
 * One page of the feed: a group's (with `groupId`) or the viewer's own, which covers
 * themselves, their group mates and their friends. The cursor's `startedAt` holds the
 * last item's end time (the feed is ordered by when sessions ended).
 */
export async function getActivityFeed(
  viewerId: string,
  options: { groupId?: string; before?: SessionCursor | null; pageSize?: number } = {},
): Promise<FeedPage> {
  const pageSize = options.pageSize ?? FEED_PAGE_SIZE;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("activity_feed", {
    ...(options.groupId ? { p_group_id: options.groupId } : {}),
    ...(options.before ? { p_before_ended_at: options.before.startedAt, p_before_id: options.before.id } : {}),
    p_limit: pageSize + 1,
  });
  if (error) {
    console.error(`Loading activity failed: ${describeError(error)}`);
    throw new Error("Could not load activity. Please try again.");
  }
  // Reading the clock is allowed here: the Supabase client has opted this request out of prerendering.
  const loadedAtMs = Date.now();
  const rows = data.slice(0, pageSize);
  const last = rows.at(-1);
  const [photos, reactions] = await Promise.all([
    getProofUrls(rows.flatMap((row) => (row.photo_path ? [row.photo_path] : []))),
    getReactions(
      rows.map((row) => row.session_id),
      viewerId,
    ),
  ]);
  return {
    items: rows.map((row) => ({
      sessionId: row.session_id,
      userId: row.user_id,
      displayName: row.display_name,
      username: row.username,
      goalTitle: row.goal_title,
      groupName: row.group_name,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      photoUrl: row.photo_path ? (photos.get(row.photo_path) ?? null) : null,
      reactions: reactions.get(row.session_id) ?? EMPTY_REACTIONS,
      isMine: row.user_id === viewerId,
    })),
    next: data.length > pageSize && last ? { startedAt: last.ended_at, id: last.session_id } : null,
    loadedAtMs,
  };
}
