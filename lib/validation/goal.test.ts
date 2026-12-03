import { describe, expect, test } from "vitest";
import { validateGoal, validateGoalDetails, type RawGoalInput } from "./goal";

const GROUP_A = "91000000-0000-0000-0000-000000000001";
const GROUP_B = "92000000-0000-0000-0000-000000000002";

const VALID: RawGoalInput = {
  title: "Security+",
  targetHours: "40",
  deadline: "2027-03-01",
  visibility: "groups",
  groupIds: [GROUP_A],
};

function errorsFor(overrides: Partial<RawGoalInput>): Record<string, string> {
  const result = validateGoal({ ...VALID, ...overrides });
  return result.isValid ? {} : (result.fieldErrors as Record<string, string>);
}

describe("validateGoal", () => {
  test("accepts a full goal and converts the fields", () => {
    expect(validateGoal(VALID)).toEqual({
      isValid: true,
      value: { title: "Security+", targetHours: 40, deadline: "2027-03-01", visibility: "groups", groupIds: [GROUP_A] },
    });
  });

  test("accepts a private goal with no target, deadline, or groups", () => {
    const result = validateGoal({ title: "Journal", targetHours: "", deadline: "", visibility: "private", groupIds: [] });

    expect(result).toEqual({
      isValid: true,
      value: { title: "Journal", targetHours: null, deadline: null, visibility: "private", groupIds: [] },
    });
  });

  test("accepts a Friends goal with or without groups", () => {
    const alone = validateGoal({ ...VALID, visibility: "friends", groupIds: [] });
    const withGroups = validateGoal({ ...VALID, visibility: "friends" });

    expect(alone.isValid && alone.value).toMatchObject({ visibility: "friends", groupIds: [] });
    expect(withGroups.isValid && withGroups.value).toMatchObject({ visibility: "friends", groupIds: [GROUP_A] });
  });

  test("keeps the groups of a private goal so sharing comes back if it is made public again", () => {
    const result = validateGoal({ ...VALID, visibility: "private" });

    expect(result.isValid && result.value.groupIds).toEqual([GROUP_A]);
  });

  test("trims the title and drops duplicate groups", () => {
    const result = validateGoal({ ...VALID, title: "  Security+ ", groupIds: [GROUP_A, GROUP_B, GROUP_A] });

    expect(result.isValid && result.value).toMatchObject({ title: "Security+", groupIds: [GROUP_A, GROUP_B] });
  });

  test("rounds the target to two decimal places", () => {
    const result = validateGoal({ ...VALID, targetHours: "12.345" });

    expect(result.isValid && result.value.targetHours).toBe(12.35);
  });

  test.each([
    ["blank", "  ", "Enter a goal name."],
    ["too long", "x".repeat(81), "Use at most 80 characters."],
  ])("rejects a %s title", (_label, title, message) => {
    expect(errorsFor({ title }).title).toBe(message);
  });

  test.each(["0", "-5", "abc", "Infinity"])("rejects target %j", (targetHours) => {
    expect(errorsFor({ targetHours }).targetHours).toMatch(/above 0/);
  });

  test("rejects a target over the maximum and accepts one at it", () => {
    expect(errorsFor({ targetHours: "10001" }).targetHours).toMatch(/at most 10,000/);
    expect(errorsFor({ targetHours: "10000" }).targetHours).toBeUndefined();
  });

  test.each(["2027-02-30", "2027-13-01", "03/01/2027", "1999-12-31", "2101-01-01"])(
    "rejects deadline %j",
    (deadline) => {
      expect(errorsFor({ deadline }).deadline).toBe("Choose a valid date, or leave it blank.");
    },
  );

  test("accepts a leap day", () => {
    expect(errorsFor({ deadline: "2028-02-29" }).deadline).toBeUndefined();
  });

  test("requires at least one group for a shared goal", () => {
    expect(errorsFor({ groupIds: [] }).groupIds).toBe("Pick at least one group, or choose Friends or Private.");
  });

  test("rejects group ids that are not UUIDs", () => {
    expect(errorsFor({ groupIds: ["not-a-uuid"] }).groupIds).toMatch(/Reload and try again/);
  });

  test("rejects an unknown visibility", () => {
    expect(errorsFor({ visibility: "everyone" }).visibility).toBe("Choose who can see this goal.");
  });
});

describe("validateGoalDetails", () => {
  test("validates a common goal's title, target, and deadline without visibility or groups", () => {
    expect(validateGoalDetails({ title: " Team Security+ ", targetHours: "500", deadline: "" })).toEqual({
      isValid: true,
      value: { title: "Team Security+", targetHours: 500, deadline: null },
    });
  });

  test("reports the same errors as a personal goal", () => {
    const result = validateGoalDetails({ title: "", targetHours: "-1", deadline: "2027-02-30" });

    expect(!result.isValid && Object.keys(result.fieldErrors).sort()).toEqual(["deadline", "targetHours", "title"]);
  });
});
