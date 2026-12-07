import { describe, expect, test } from "vitest";
import { asStatusState, STATUS_LABELS } from "./constants";
import { GENERIC_TIMER_ERROR, isKnownTimerError, timerErrorMessage } from "./errors";

describe("timer errors", () => {
  test("explains an open session and a goal that cannot take time", () => {
    expect(timerErrorMessage("LDACT")).toMatch(/session in progress/);
    expect(timerErrorMessage("LDGOL")).toMatch(/can't log time to that goal/);
    expect(isKnownTimerError("LDACT")).toBe(true);
  });

  test("asks to wait a moment when the timer is changed too often", () => {
    expect(timerErrorMessage("LDRAT")).toMatch(/Too many timer changes in a minute/);
    expect(isKnownTimerError("LDRAT")).toBe(true);
  });

  test("falls back to a generic message for anything unexpected", () => {
    expect(timerErrorMessage("23505")).toBe(GENERIC_TIMER_ERROR);
    expect(timerErrorMessage(null)).toBe(GENERIC_TIMER_ERROR);
    expect(isKnownTimerError(undefined)).toBe(false);
  });
});

describe("status states", () => {
  test("uses exactly the three status labels", () => {
    expect(Object.values(STATUS_LABELS)).toEqual(["Locked In", "Off the Clock", "Vacation mode"]);
  });

  test("reads unknown or missing values as Off the Clock", () => {
    expect(asStatusState("locked_in")).toBe("locked_in");
    expect(asStatusState("resting")).toBe("resting");
    expect(asStatusState("napping")).toBe("off_the_clock");
    expect(asStatusState(null)).toBe("off_the_clock");
  });
});
