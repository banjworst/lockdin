import type { GoalVisibility } from "./constants";

interface SharedGoal {
  visibility: GoalVisibility;
  sharedGroups: { name: string }[];
}

/**
 * "Shared to Gym, Study", "Only you", "Not shared to any group", "Friends", or
 * "Friends and Gym, Study".
 */
export function sharingLabel(goal: SharedGoal): string {
  if (goal.visibility === "private") {
    return "Only you";
  }
  const groupNames = goal.sharedGroups.map((group) => group.name).join(", ");
  if (goal.visibility === "friends") {
    return groupNames ? `Friends and ${groupNames}` : "Friends";
  }
  return groupNames ? `Shared to ${groupNames}` : "Not shared to any group";
}
