import type { GroupMember } from "./queries";

export type LeaveOutcome =
  | { kind: "simple" }
  | { kind: "deletes-group" }
  | { kind: "hands-off"; nextAdminName: string };

/**
 * What happens if this user leaves, matching the database's handoff rule:
 * the earliest-joined remaining member becomes admin if no other admin is left.
 * Expects members ordered by join time, as getGroupDetail returns them.
 */
export function leaveOutcome(members: readonly GroupMember[], userId: string): LeaveOutcome {
  const me = members.find((member) => member.userId === userId);
  const others = members.filter((member) => member.userId !== userId);

  if (others.length === 0) {
    return { kind: "deletes-group" };
  }
  const isLastAdmin = me?.role === "admin" && !others.some((member) => member.role === "admin");
  if (isLastAdmin) {
    return { kind: "hands-off", nextAdminName: others[0].displayName };
  }
  return { kind: "simple" };
}
