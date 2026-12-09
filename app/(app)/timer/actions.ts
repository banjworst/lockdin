"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { readUuid } from "@/lib/groups/action-helpers";
import { getSessionCompleteSummary, type SessionCompleteSummary } from "@/lib/sessions/complete";
import { createClient } from "@/lib/supabase/server";
import { isKnownTimerError, timerErrorMessage } from "@/lib/timer/errors";
import { getTimerState, type TimerState } from "@/lib/timer/queries";
import { isUuid, readString } from "@/lib/validation/shared";

export interface TimerActionState {
  timer: TimerState;
  error?: string;
  /** Shown once, e.g. when a paused session already ended on its own. */
  notice?: string;
  /** Set when this action saw the open session finish, with the time it added to its goal. */
  ended?: { sessionId: string; goalId: string; addedSeconds: number };
  /** When the user ended the session themselves: what the session-complete sheet shows. */
  summary?: SessionCompleteSummary;
}

const INTENTS = ["start", "end", "resume", "sync", "rest", "unrest"] as const;
type Intent = (typeof INTENTS)[number];

function readIntent(formData: FormData): Intent | null {
  const value = readString(formData, "intent");
  return (INTENTS as readonly string[]).includes(value) ? (value as Intent) : null;
}

type RpcResult = { error: { code: string; message: string } | null; data?: unknown };

/** Calls the database function for an intent. Start needs a goal id from the form. */
async function runIntent(intent: Intent, formData: FormData): Promise<RpcResult | "invalid"> {
  const supabase = await createClient();
  switch (intent) {
    case "start": {
      const goalId = readUuid(formData, "goalId");
      return goalId ? supabase.rpc("start_session", { p_goal_id: goalId }) : "invalid";
    }
    case "end":
      return supabase.rpc("end_session");
    case "resume":
      return supabase.rpc("resume_session");
    case "sync":
      return supabase.rpc("sync_my_timer");
    case "rest":
      return supabase.rpc("set_resting", { p_is_resting: true });
    case "unrest":
      return supabase.rpc("set_resting", { p_is_resting: false });
  }
}

/**
 * The final duration of a session that was open before this action and is now finished,
 * for the progress bar's "just added" fill. Null when it is still open or can't be read.
 */
async function readEndedSession(
  sessionId: string | undefined,
  userId: string,
): Promise<TimerActionState["ended"] | undefined> {
  // The id comes back from the browser, so only use it to look up the user's own session.
  if (!sessionId || !isUuid(sessionId)) {
    return undefined;
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("goal_id, duration_seconds")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .not("ended_at", "is", null)
    .maybeSingle();
  if (error) {
    // Only the animation depends on this, so log and carry on.
    console.error(`Failed to read ended session: ${describeError(error)}`);
    return undefined;
  }
  return data ? { sessionId, goalId: data.goal_id, addedSeconds: data.duration_seconds } : undefined;
}

/**
 * Every timer button posts here with an `intent`: start (with goalId), end, resume,
 * sync (apply the check-in pause), rest, or unrest. Returns the fresh timer state.
 */
export async function timerAction(prev: TimerActionState, formData: FormData): Promise<TimerActionState> {
  const { user, profile } = await requireProfile();
  const intent = readIntent(formData);
  const result = intent ? await runIntent(intent, formData) : "invalid";

  if (result === "invalid") {
    return { timer: prev.timer, error: intent === "start" ? "Pick a goal first." : timerErrorMessage(null) };
  }
  if (result.error) {
    if (!isKnownTimerError(result.error.code)) {
      console.error(`Timer ${intent} failed: ${describeError(result.error)}`);
    }
    return { timer: await getTimerState(user.id), error: timerErrorMessage(result.error.code) };
  }

  const timer = await getTimerState(user.id);
  // Ending or starting changes progress bars and statuses shown on other pages.
  if (intent !== "sync") {
    revalidatePath("/", "layout");
  }
  const notice =
    intent === "resume" && result.data === false
      ? "That session already ended, so its time before the pause was saved."
      : undefined;
  const previous = prev.timer.session;
  const ended = previous && timer.session?.id !== previous.id ? await readEndedSession(previous.id, user.id) : undefined;
  const summary = intent === "end" && ended ? await readSummary(ended, user.id, profile.timezone) : undefined;
  return { timer, notice, ended, summary };
}

/** The session-complete sheet is extra: if building it fails, the session still ended fine. */
async function readSummary(
  ended: NonNullable<TimerActionState["ended"]>,
  userId: string,
  timezone: string,
): Promise<SessionCompleteSummary | undefined> {
  try {
    return (await getSessionCompleteSummary(ended, userId, timezone)) ?? undefined;
  } catch (error) {
    console.error(`Building session summary failed: ${describeError(error)}`);
    return undefined;
  }
}
