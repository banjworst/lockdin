import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { OpenSession } from "./clock";
import { asStatusState, type StatusState } from "./constants";
import { toLiveStatus, type LiveStatus } from "./live-status";

// Queries run as the signed-in user; row-level security decides what comes back.

export interface TimerState {
  session: OpenSession | null;
  status: StatusState;
  /** Server clock when this state was read, so the browser can correct for a skewed device clock. */
  serverNow: string;
}

export interface LoggableGoal {
  id: string;
  title: string;
  /** Set for a group's common goal. */
  groupName: string | null;
}

const LOAD_ERROR = "Could not load the timer. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

/** The user's open session and status, after applying the check-in rules up to now. */
export async function getTimerState(userId: string): Promise<TimerState> {
  const supabase = await createClient();
  const sync = await supabase.rpc("sync_my_timer");
  if (sync.error) {
    fail("Failed to sync timer", sync.error);
  }

  const [sessionResult, statusResult] = await Promise.all([
    supabase
      .from("sessions")
      .select("id, goal_id, started_at, running_since, paused_at, duration_seconds, goals(title)")
      .eq("user_id", userId)
      .is("ended_at", null)
      .maybeSingle(),
    supabase.from("user_statuses").select("state").eq("user_id", userId).maybeSingle(),
  ]);
  if (sessionResult.error) {
    fail("Failed to load session", sessionResult.error);
  }
  if (statusResult.error) {
    fail("Failed to load status", statusResult.error);
  }

  const row = sessionResult.data;
  return {
    session: row
      ? {
          id: row.id,
          goalId: row.goal_id,
          goalTitle: row.goals.title,
          startedAt: row.started_at,
          runningSince: row.running_since,
          pausedAt: row.paused_at,
          durationSeconds: row.duration_seconds,
        }
      : null,
    status: asStatusState(statusResult.data?.state),
    serverNow: new Date().toISOString(),
  };
}

/**
 * Goals the user can start a session on: their own, then the common goals of groups
 * they are in that use one. Also returns the goal of their latest session, to preselect.
 */
export async function listLoggableGoals(userId: string): Promise<{ goals: LoggableGoal[]; lastGoalId: string | null }> {
  const supabase = await createClient();
  const [ownResult, commonResult, lastResult] = await Promise.all([
    supabase.from("goals").select("id, title").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase
      .from("goals")
      .select("id, title, groups!goals_group_id_fkey!inner(name, goal_mode)")
      .not("group_id", "is", null)
      .eq("groups.goal_mode", "common")
      .order("created_at", { ascending: false }),
    supabase
      .from("sessions")
      .select("goal_id")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (ownResult.error) {
    fail("Failed to list own goals", ownResult.error);
  }
  if (commonResult.error) {
    fail("Failed to list common goals", commonResult.error);
  }
  if (lastResult.error) {
    fail("Failed to load last session", lastResult.error);
  }

  return {
    goals: [
      ...ownResult.data.map((goal) => ({ id: goal.id, title: goal.title, groupName: null })),
      ...commonResult.data.map((goal) => ({ id: goal.id, title: goal.title, groupName: goal.groups.name })),
    ],
    lastGoalId: lastResult.data?.goal_id ?? null,
  };
}

/** Live status for each of the given users the viewer may see; anyone missing is Off the Clock. */
export async function listStatuses(userIds: string[]): Promise<Record<string, LiveStatus>> {
  if (userIds.length === 0) {
    return {};
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_statuses")
    .select("user_id, state, updated_at")
    .in("user_id", userIds);
  if (error) {
    fail("Failed to load statuses", error);
  }
  return Object.fromEntries(userIds.map((id) => [id, toLiveStatus(data.find((row) => row.user_id === id))]));
}

export interface StatusPerson {
  userId: string;
  displayName: string;
  username: string;
}

/**
 * Everyone whose live status the viewer may see: group mates and friends, as profile
 * row-level security allows (it also shows people with a pending request to you, whose
 * status stays hidden until you accept, so they never show as Locked In).
 */
export async function listPeopleWithVisibleStatus(userId: string): Promise<StatusPerson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, username")
    .neq("id", userId)
    .order("display_name");
  if (error) {
    fail("Failed to load people", error);
  }
  return data.map((row) => ({ userId: row.id, displayName: row.display_name, username: row.username }));
}
