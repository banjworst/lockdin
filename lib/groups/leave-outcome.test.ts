import { describe, expect, test } from "vitest";
import type { GroupMember } from "./queries";
import { leaveOutcome } from "./leave-outcome";

function member(userId: string, role: GroupMember["role"], displayName = userId): GroupMember {
  return { userId, username: userId, displayName, role, joinedAt: "2026-11-27T00:00:00Z" };
}

describe("leaveOutcome", () => {
  test("the last member leaving deletes the group", () => {
    expect(leaveOutcome([member("ana", "admin")], "ana")).toEqual({ kind: "deletes-group" });
  });

  test("the only admin leaving hands off to the earliest-joined member", () => {
    const members = [member("ana", "admin"), member("ben", "member", "Ben"), member("cleo", "member")];

    expect(leaveOutcome(members, "ana")).toEqual({ kind: "hands-off", nextAdminName: "Ben" });
  });

  test("an admin leaving while another admin remains needs no handoff", () => {
    const members = [member("ana", "admin"), member("ben", "admin")];

    expect(leaveOutcome(members, "ana")).toEqual({ kind: "simple" });
  });

  test("a regular member leaving needs no handoff", () => {
    const members = [member("ana", "admin"), member("ben", "member")];

    expect(leaveOutcome(members, "ben")).toEqual({ kind: "simple" });
  });
});
