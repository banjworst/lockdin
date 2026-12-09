import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { SessionCursor, Stretch } from "./format";

// Session history (PRD 4.4). Your own sessions and a session's details are read as the
// signed-in user, so row-level security decides what comes back. A group's history uses
// group_session_history, which checks membership itself
// (supabase/migrations/*_session_history.sql).

export const SESSION_PAGE_SIZE = 30;

export interface SessionSummary {
  id: string;
  goalId: string;
  /** Null for a group's common goal after you left that group. */
  goalTitle: string | null;
  /** Set for a group's common goal. */
  groupName: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  endReason: string | null;
}

export interface GroupSessionSummary extends SessionSummary {
  userId: string;
  displayName: string;
  username: string;
}

export interface SessionPage<T> {
  sessions: T[];
  /** Where the next page starts, or null on the last page. */
  next: SessionCursor | null;
  /** When this was read (ms), for labels like "Today". */
  loadedAtMs: number;
}

export interface SessionDetail extends SessionSummary {
  /** Proof photo path in the proofs bucket, or null. Whether the viewer may see it is up to storage. */
  photoPath: string | null;
  userId: string;
  displayName: string;
  username: string;
  isMine: boolean;
  stretches: Stretch[];
}

const LOAD_ERROR = "Could not load sessions. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

/** Splits one extra row off the end: if it came back, there is another page. */
function toPage<T extends { id: string; startedAt: string }>(rows: T[], pageSize: number): SessionPage<T> {
  const sessions = rows.slice(0, pageSize);
  const last = sessions.at(-1);
  return {
    sessions,
    next: rows.length > pageSize && last ? { startedAt: last.startedAt, id: last.id } : null,
    // Reading the clock is allowed here: the Supabase client has opted this request out of prerendering.
    loadedAtMs: Date.now(),
  };
}

interface SessionRow {
  id: string;
  goal_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  end_reason: string | null;
  goals: { title: string; groups: { name: string } | null } | null;
}

const SESSION_COLUMNS =
  "id, goal_id, started_at, ended_at, duration_seconds, end_reason, goals(title, groups!goals_group_id_fkey(name))";

function toSummary(row: SessionRow): SessionSummary {
  return {
    id: row.id,
    goalId: row.goal_id,
    goalTitle: row.goals?.title ?? null,
    groupName: row.goals?.groups?.name ?? null,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? row.started_at,
    durationSeconds: row.duration_seconds,
    endReason: row.end_reason,
  };
}

/**
 * A user's finished sessions that the viewer may see, newest first, one page at a time:
 * all of your own, or a friend's on goals you can see.
 */
export async function listUserSessions(
  userId: string,
  before: SessionCursor | null,
  pageSize = SESSION_PAGE_SIZE,
): Promise<SessionPage<SessionSummary>> {
  const supabase = await createClient();
  let query = supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .not("ended_at", "is", null)
    .order("started_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);
  if (before) {
    // readCursor only lets through a timestamp and a UUID, so this filter can't be bent.
    query = query.or(`started_at.lt.${before.startedAt},and(started_at.eq.${before.startedAt},id.lt.${before.id})`);
  }
  const { data, error } = await query.returns<SessionRow[]>();
  if (error) {
    fail("Failed to load sessions", error);
  }
  return toPage(data.map(toSummary), pageSize);
}

/** A group's finished sessions (on the goals it shows), newest first. Empty for non-members. */
export async function listGroupSessions(
  groupId: string,
  before: SessionCursor | null,
  pageSize = SESSION_PAGE_SIZE,
): Promise<SessionPage<GroupSessionSummary>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_session_history", {
    p_group_id: groupId,
    p_limit: pageSize + 1,
    ...(before ? { p_before_started_at: before.startedAt, p_before_id: before.id } : {}),
  });
  if (error) {
    fail("Failed to load group sessions", error);
  }
  const rows = data.map((row) => ({
    id: row.session_id,
    goalId: row.goal_id,
    goalTitle: row.goal_title,
    groupName: null,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    endReason: row.end_reason,
    userId: row.user_id,
    displayName: row.display_name,
    username: row.username,
  }));
  return toPage(rows, pageSize);
}

interface DetailRow extends SessionRow {
  user_id: string;
  photo_path: string | null;
  profiles: { display_name: string; username: string } | null;
  session_stretches: { started_at: string; ended_at: string }[];
}

/**
 * One finished session with its running stretches, or null if it doesn't exist, is still
 * running, or the user isn't allowed to see it.
 */
export async function getSessionDetail(sessionId: string, viewerId: string): Promise<SessionDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select(
      `${SESSION_COLUMNS}, user_id, photo_path, profiles!sessions_user_id_fkey(display_name, username), session_stretches(started_at, ended_at)`,
    )
    .eq("id", sessionId)
    .not("ended_at", "is", null)
    .returns<DetailRow[]>()
    .maybeSingle();
  if (error) {
    fail("Failed to load session", error);
  }
  if (!data) {
    return null;
  }
  return {
    ...toSummary(data),
    photoPath: data.photo_path,
    userId: data.user_id,
    // A session you can see always has a profile you can see; the fallback is only for types.
    displayName: data.profiles?.display_name ?? "Someone",
    username: data.profiles?.username ?? "",
    isMine: data.user_id === viewerId,
    stretches: data.session_stretches.map((s) => ({ startedAt: s.started_at, endedAt: s.ended_at })),
  };
}
