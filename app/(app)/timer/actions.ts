"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { readUuid } from "@/lib/groups/action-helpers";
import { createClient } from "@/lib/supabase/server";
import { isKnownTimerError, timerErrorMessage } from "@/lib/timer/errors";
import { getTimerState, type TimerState } from "@/lib/timer/queries";
import { readString } from "@/lib/validation/shared";

export interface TimerActionState {
  timer: TimerState;
  error?: string;
  /** Shown once, e.g. when a paused session already ended on its own. */
  notice?: string;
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
 * Every timer button posts here with an `intent`: start (with goalId), end, resume,
 * sync (apply the check-in pause), rest, or unrest. Returns the fresh timer state.
 */
export async function timerAction(prev: TimerActionState, formData: FormData): Promise<TimerActionState> {
  const { user } = await requireProfile();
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
  return { timer, notice };
}
