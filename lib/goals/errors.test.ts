import { describe, expect, test } from "vitest";
import { GENERIC_GOAL_ERROR, goalErrorMessage, isKnownGoalError } from "./errors";

describe("goalErrorMessage", () => {
  test("maps known codes", () => {
    expect(goalErrorMessage("LDGNF")).toBe("That goal no longer exists.");
    expect(goalErrorMessage("LDGRP")).toMatch(/groups you're in/);
    expect(goalErrorMessage("LDRAT")).toMatch(/too many times this hour/);
  });

  test.each([undefined, null, "", "23514"])("falls back for %j", (code) => {
    expect(goalErrorMessage(code)).toBe(GENERIC_GOAL_ERROR);
  });
});

describe("isKnownGoalError", () => {
  test("recognizes only our codes", () => {
    expect(isKnownGoalError("LDGRP")).toBe(true);
    expect(isKnownGoalError("23514")).toBe(false);
    expect(isKnownGoalError(undefined)).toBe(false);
  });
});
