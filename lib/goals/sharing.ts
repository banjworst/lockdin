import type { GoalVisibility } from "./constants";

interface SharedGoal {
  visibility: GoalVisibility;
  sharedGroups: { name: string }[];
}

/** "Shared to Gym, Study", "Only you", or "Not shared to any group". */
export function sharingLabel(goal: SharedGoal): string {
  if (goal.visibility === "private") {
    return "Only you";
  }
  return goal.sharedGroups.length > 0
    ? `Shared to ${goal.sharedGroups.map((group) => group.name).join(", ")}`
    : "Not shared to any group";
}
