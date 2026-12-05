import { asStatusState, type StatusState } from "./constants";

/**
 * A user's live status as group mates and friends see it. `since` is when the status
 * last changed (user_statuses.updated_at): for Locked In, when they started or resumed.
 * Only status and time are shared, never which goal (it could be a private one).
 */
export interface LiveStatus {
  state: StatusState;
  since: string | null;
}

export const OFF_THE_CLOCK: LiveStatus = { state: "off_the_clock", since: null };

/** A status row from the database or Realtime; a missing row reads as Off the Clock. */
export function toLiveStatus(row: { state?: string | null; updated_at?: string | null } | null | undefined): LiveStatus {
  if (!row) {
    return OFF_THE_CLOCK;
  }
  return { state: asStatusState(row.state), since: row.updated_at ?? null };
}

/**
 * Seconds someone has been Locked In at `nowMs`, or null when they aren't (or the start
 * isn't known). Never negative, so a browser clock slightly behind reads as 0.
 */
export function lockedInSeconds(status: LiveStatus | undefined, nowMs: number): number | null {
  if (!status || status.state !== "locked_in" || status.since === null) {
    return null;
  }
  const sinceMs = Date.parse(status.since);
  if (Number.isNaN(sinceMs)) {
    return null;
  }
  return Math.max(0, Math.floor((nowMs - sinceMs) / 1000));
}

/** The people who are Locked In right now, longest first. */
export function lockedInNow<T extends { userId: string }>(people: T[], statuses: Record<string, LiveStatus>): T[] {
  const sinceMs = (person: T): number => {
    const since = statuses[person.userId]?.since;
    return since ? Date.parse(since) : Number.POSITIVE_INFINITY;
  };
  return people
    .filter((person) => statuses[person.userId]?.state === "locked_in")
    .toSorted((a, b) => sinceMs(a) - sinceMs(b));
}
