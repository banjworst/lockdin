// Mirror the goals table constraints in supabase/migrations/*_create_goals.sql.
export const GOAL_TITLE_MAX_LENGTH = 80;
export const GOAL_TARGET_HOURS_MAX = 10_000;

export type GoalVisibility = "private" | "groups" | "friends";

export const GOAL_VISIBILITIES: readonly GoalVisibility[] = ["private", "groups", "friends"];

export const GOAL_VISIBILITY_LABELS: Record<GoalVisibility, string> = {
  private: "Private",
  groups: "Groups",
  friends: "Friends",
};

/** The visibility a raw value names, or null for anything else. */
export function parseVisibility(raw: string | null | undefined): GoalVisibility | null {
  return GOAL_VISIBILITIES.find((visibility) => visibility === raw) ?? null;
}
