// Streaks (PRD 4.9; decisions P1 and P2 in docs/DECISIONS-PENDING.md).
//
// A streak day is a day on the user's own calendar with time from a finished session.
// Resting days pause a streak: they neither break it nor add to it. Today only adds once
// you log time; until then a streak that ran through yesterday is still alive ("at risk").

export type StreakDayKind = "active" | "resting";

export interface StreakDay {
  /** YYYY-MM-DD on the user's calendar. */
  day: string;
  kind: StreakDayKind;
}

export interface Streak {
  /** Consecutive days, skipping Resting days, ending today or yesterday. */
  current: number;
  /** The longest the streak has been. */
  best: number;
  /** Time is already logged today. */
  doneToday: boolean;
  /** Resting today, so the streak is on hold. */
  paused: boolean;
  /** A streak is going, today has no time yet, and today isn't a Resting day. */
  atRisk: boolean;
}

const MS_PER_DAY = 86_400_000;

function previousDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - MS_PER_DAY).toISOString().slice(0, 10);
}

function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + MS_PER_DAY).toISOString().slice(0, 10);
}

/** The streak as of `today` (YYYY-MM-DD on the user's calendar). */
export function computeStreak(days: readonly StreakDay[], today: string): Streak {
  const active = new Set(days.filter((d) => d.kind === "active").map((d) => d.day));
  const resting = new Set(days.filter((d) => d.kind === "resting").map((d) => d.day));
  const earliest = days.reduce<string | null>((min, d) => (min === null || d.day < min ? d.day : min), null);

  const doneToday = active.has(today);
  const paused = !doneToday && resting.has(today);

  let current = doneToday ? 1 : 0;
  if (earliest !== null) {
    for (let day = previousDay(today); day >= earliest; day = previousDay(day)) {
      if (active.has(day)) {
        current += 1;
      } else if (!resting.has(day)) {
        break;
      }
    }
  }

  let best = 0;
  if (earliest !== null) {
    let run = 0;
    for (let day = earliest; day <= today; day = nextDay(day)) {
      if (active.has(day)) {
        run += 1;
        best = Math.max(best, run);
      } else if (!resting.has(day) && day !== today) {
        run = 0;
      }
    }
  }

  return { current, best: Math.max(best, current), doneToday, paused, atRisk: current > 0 && !doneToday && !paused };
}
