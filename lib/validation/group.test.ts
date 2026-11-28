import { describe, expect, test } from "vitest";
import { GROUP_DESCRIPTION_MAX_LENGTH, GROUP_NAME_MAX_LENGTH } from "@/lib/groups/constants";
import { validateGroup, validateGroupUpdate, validateInviteUsername } from "./group";

const VALID = { name: "Cert Crew", description: "Security+ by March", timezone: "America/Chicago", goalMode: "individual" };

describe("validateGroupUpdate", () => {
  test("accepts the same fields without a timezone", () => {
    const update = { name: VALID.name, description: VALID.description, goalMode: VALID.goalMode };
    expect(validateGroupUpdate(update)).toEqual({ isValid: true, value: update });
  });

  test("checks the name like a new group", () => {
    const result = validateGroupUpdate({ name: " ", description: "", goalMode: "individual" });
    expect(!result.isValid && result.fieldErrors.name).toBe("Enter a group name.");
  });
});

describe("validateGroup", () => {
  test("accepts valid input", () => {
    expect(validateGroup(VALID)).toEqual({ isValid: true, value: VALID });
  });

  test("trims the name and description", () => {
    const result = validateGroup({ ...VALID, name: "  Cert Crew ", description: "  hi  " });

    expect(result).toEqual({ isValid: true, value: { ...VALID, description: "hi" } });
  });

  test("allows an empty description", () => {
    expect(validateGroup({ ...VALID, description: "" }).isValid).toBe(true);
  });

  test("rejects a blank name", () => {
    const result = validateGroup({ ...VALID, name: "   " });

    expect(!result.isValid && result.fieldErrors.name).toBe("Enter a group name.");
  });

  test("rejects a name over the limit and accepts one at it", () => {
    const tooLong = validateGroup({ ...VALID, name: "x".repeat(GROUP_NAME_MAX_LENGTH + 1) });
    const atLimit = validateGroup({ ...VALID, name: "x".repeat(GROUP_NAME_MAX_LENGTH) });

    expect(!tooLong.isValid && tooLong.fieldErrors.name).toMatch(/at most/);
    expect(atLimit.isValid).toBe(true);
  });

  test("rejects a description over the limit", () => {
    const result = validateGroup({
      ...VALID,
      description: "x".repeat(GROUP_DESCRIPTION_MAX_LENGTH + 1),
    });

    expect(!result.isValid && result.fieldErrors.description).toMatch(/at most/);
  });

  test("accepts the common goal mode", () => {
    const result = validateGroup({ ...VALID, goalMode: "common" });

    expect(result.isValid && result.value.goalMode).toBe("common");
  });

  test("rejects an unknown goal mode", () => {
    const result = validateGroup({ ...VALID, goalMode: "both" });

    expect(!result.isValid && result.fieldErrors.goalMode).toBe("Choose how the group tracks goals.");
  });

  test("rejects an unknown timezone", () => {
    const result = validateGroup({ ...VALID, timezone: "Mars/Olympus" });

    expect(!result.isValid && result.fieldErrors.timezone).toBe("Choose a valid timezone.");
  });
});

describe("validateInviteUsername", () => {
  test.each([
    ["sam_k", "sam_k"],
    ["  Sam_K  ", "sam_k"],
    ["@sam_k", "sam_k"],
  ])("normalizes %j to %j", (raw, expected) => {
    expect(validateInviteUsername(raw)).toEqual({ isValid: true, value: { username: expected } });
  });

  test.each(["", "ab", "sam k", "sam-k", "@@sam"])("rejects %j", (raw) => {
    expect(validateInviteUsername(raw).isValid).toBe(false);
  });
});
