import { describeError } from "@/lib/errors";
import { PACE_WINDOW_DAYS, paceWindowDays, recentSeconds, type Stretch } from "@/lib/progress/projection";
import { createClient } from "@/lib/supabase/server";
import { parseVisibility, type GoalVisibility } from "./constants";

// Queries run as the signed-in user; row-level security decides which goals come back.
// Logged time (in seconds) comes from finished sessions (the goal_progress view), counted once per
// goal however many groups it is shared to.

export interface Goal {
  id: string;
  title: string;
  targetHours: number | null;
  deadline: string | null;
  visibility: GoalVisibility;
  loggedSeconds: number;
  /** Recent pace, for the projected finish date. Loaded only where a projection is shown. */
  pace?: GoalPace;
}

export interface GoalPace {
  /** Finished-session time inside the pace window, as of asOfMs. */
  recentSeconds: number;
  goalCreatedAtMs: number;
  /** When this was read. */
  asOfMs: number;
}

export interface MyGoal extends Goal {
  sharedGroups: { id: string; name: string }[];
}

export interface GroupGoal extends Goal {
  ownerId: string;
  ownerName: string;
  ownerUsername: string;
  isMine: boolean;
}

const LOAD_ERROR = "Could not load goals. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

interface GoalRow {
  id: string;
  title: string;
  target_hours: number | null;
  deadline: string | null;
  visibility: string;
  created_at: string;
}

type LoggedSeconds = ReadonlyMap<string, number>;

function toGoal(row: GoalRow, logged: LoggedSeconds): Goal {
  return {
    id: row.id,
    title: row.title,
    targetHours: row.target_hours === null ? null : Number(row.target_hours),
    deadline: row.deadline,
    visibility: parseVisibility(row.visibility) ?? "private",
    loggedSeconds: logged.get(row.id) ?? 0,
  };
}

/** Seconds logged per goal, for the goals given. Goals with no finished sessions are absent. */
async function loadLoggedSeconds(goalIds: string[]): Promise<LoggedSeconds> {
  if (goalIds.length === 0) {
    return new Map();
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("goal_progress").select("goal_id, logged_seconds").in("goal_id", goalIds);
  if (error) {
    fail("Failed to load goal progress", error);
  }
  return new Map(
    data.flatMap((row) => (row.goal_id ? [[row.goal_id, Number(row.logged_seconds ?? 0)] as const] : [])),
  );
}

const MS_PER_DAY = 86_400_000;

/**
 * Each goal's recent pace: time from finished sessions in the last few weeks (PRD 4.8).
 * A running session is added on the page, live.
 */
async function loadPace(rows: readonly GoalRow[]): Promise<ReadonlyMap<string, GoalPace>> {
  if (rows.length === 0) {
    return new Map();
  }
  const supabase = await createClient();
  // After createClient (which reads cookies), so the page is already dynamic here.
  const asOfMs = Date.now();
  const { data, error } = await supabase
    .from("session_stretches")
    .select("goal_id, started_at, ended_at, sessions!inner(ended_at)")
    .in(
      "goal_id",
      rows.map((row) => row.id),
    )
    .gte("ended_at", new Date(asOfMs - PACE_WINDOW_DAYS * MS_PER_DAY).toISOString())
    .not("sessions.ended_at", "is", null);
  if (error) {
    fail("Failed to load goal pace", error);
  }
  const stretchesByGoal = new Map<string, Stretch[]>();
  for (const row of data) {
    const stretch = { startedAtMs: Date.parse(row.started_at), endedAtMs: Date.parse(row.ended_at) };
    stretchesByGoal.set(row.goal_id, [...(stretchesByGoal.get(row.goal_id) ?? []), stretch]);
  }
  return new Map(
    rows.map((row) => {
      const goalCreatedAtMs = Date.parse(row.created_at);
      const windowDays = paceWindowDays(goalCreatedAtMs, asOfMs);
      const recent = recentSeconds(stretchesByGoal.get(row.id) ?? [], windowDays, asOfMs);
      return [row.id, { recentSeconds: recent, goalCreatedAtMs, asOfMs }] as const;
    }),
  );
}

const GOAL_COLUMNS = "id, title, target_hours, deadline, visibility, created_at";

/** The user's own goals with the groups each is shared to, newest first. */
export async function listMyGoals(userId: string): Promise<MyGoal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .select(`${GOAL_COLUMNS}, goal_groups(groups(id, name))`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    fail("Failed to list goals", error);
  }
  const [logged, pace] = await Promise.all([loadLoggedSeconds(data.map((row) => row.id)), loadPace(data)]);
  return data.map((row) => ({
    ...toGoal(row, logged),
    pace: pace.get(row.id),
    sharedGroups: row.goal_groups.map((link) => ({ id: link.groups.id, name: link.groups.name })),
  }));
}

/** One of the user's own goals, or null if it does not exist or belongs to someone else. */
export async function getMyGoal(goalId: string, userId: string): Promise<MyGoal | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .select(`${GOAL_COLUMNS}, goal_groups(groups(id, name))`)
    .eq("id", goalId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    fail("Failed to load goal", error);
  }
  if (!data) {
    return null;
  }
  const [logged, pace] = await Promise.all([loadLoggedSeconds([data.id]), loadPace([data])]);
  return {
    ...toGoal(data, logged),
    pace: pace.get(data.id),
    sharedGroups: data.goal_groups.map((link) => ({ id: link.groups.id, name: link.groups.name })),
  };
}

/** Goals shared to a group that the user is allowed to see (private ones never appear). */
export async function listGroupGoals(groupId: string, userId: string): Promise<GroupGoal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goal_groups")
    .select(`goals!inner(${GOAL_COLUMNS}, user_id, profiles(username, display_name))`)
    .eq("group_id", groupId)
    .order("created_at");
  if (error) {
    fail("Failed to list group goals", error);
  }
  const logged = await loadLoggedSeconds(data.map(({ goals: row }) => row.id));
  // Only personal goals are shared through goal_groups, so each has an owner profile.
  return data.flatMap(({ goals: row }) =>
    row.user_id && row.profiles
      ? [
          {
            ...toGoal(row, logged),
            ownerId: row.user_id,
            ownerName: row.profiles.display_name,
            ownerUsername: row.profiles.username,
            isMine: row.user_id === userId,
          },
        ]
      : [],
  );
}

/** The group's common goal, or null if it has none (or the user is not a member). */
export async function getGroupCommonGoal(groupId: string): Promise<Goal | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").select(GOAL_COLUMNS).eq("group_id", groupId).maybeSingle();
  if (error) {
    fail("Failed to load common goal", error);
  }
  if (!data) {
    return null;
  }
  const [logged, pace] = await Promise.all([loadLoggedSeconds([data.id]), loadPace([data])]);
  return { ...toGoal(data, logged), pace: pace.get(data.id) };
}

/**
 * Another person's goals that the user is allowed to see, newest first: their Friends
 * goals for a friend, plus any shared to groups the two are both in.
 */
export async function listVisibleGoalsOf(ownerId: string): Promise<Goal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .select(GOAL_COLUMNS)
    .eq("user_id", ownerId)
    .order("created_at", { ascending: false });
  if (error) {
    fail("Failed to list a person's goals", error);
  }
  const logged = await loadLoggedSeconds(data.map((row) => row.id));
  return data.map((row) => toGoal(row, logged));
}

export interface GoalWithPace extends Goal {
  pace: GoalPace;
  /** Set for a group's common goal. */
  groupName: string | null;
}

/** Any goal the user can see, with its pace: for the summary shown when a session ends. */
export async function getGoalWithPace(goalId: string): Promise<GoalWithPace | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .select(`${GOAL_COLUMNS}, groups!goals_group_id_fkey(name)`)
    .eq("id", goalId)
    .maybeSingle();
  if (error) {
    fail("Failed to load goal", error);
  }
  if (!data) {
    return null;
  }
  const [logged, pace] = await Promise.all([loadLoggedSeconds([data.id]), loadPace([data])]);
  const goalPace = pace.get(data.id);
  return goalPace ? { ...toGoal(data, logged), pace: goalPace, groupName: data.groups?.name ?? null } : null;
}
