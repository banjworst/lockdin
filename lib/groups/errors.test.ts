import { describe, expect, test } from "vitest";
import { GENERIC_GROUP_ERROR, groupErrorMessage, isKnownGroupError } from "./errors";

describe("groupErrorMessage", () => {
  test.each([
    ["LDFUL", "This group is full (25 members max)."],
    ["LDADM", "Make someone else an admin first."],
    ["LDMEM", "They're already in this group."],
    ["LDDUP", "They already have an invite to this group."],
    ["LDPRM", "Only group admins can do that."],
    ["LDTOK", "This invite link is invalid or was turned off. Ask for a new one."],
    ["LDNIV", "That invite is no longer available."],
    ["LDEXP", "This invite link has expired. Ask the group admin for a new one."],
    ["LDRAT", "You've done that too many times this hour. Try again later."],
  ])("maps %s to a friendly message", (code, message) => {
    expect(groupErrorMessage(code)).toBe(message);
  });

  test.each([undefined, null, "", "23505", "PGRST116"])(
    "falls back to a generic message for %j",
    (code) => {
      expect(groupErrorMessage(code)).toBe(GENERIC_GROUP_ERROR);
    },
  );
});

describe("isKnownGroupError", () => {
  test("recognizes our codes", () => {
    expect(isKnownGroupError("LDFUL")).toBe(true);
  });

  test.each([undefined, null, "", "42501"])("does not recognize %j", (code) => {
    expect(isKnownGroupError(code)).toBe(false);
  });
});
