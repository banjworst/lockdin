import { describe, expect, it } from "vitest";
import { validateWeeklyTarget } from "./weekly-target";

describe("validateWeeklyTarget", () => {
  it("accepts hours, rounded to two decimals", () => {
    expect(validateWeeklyTarget(" 7.456 ")).toEqual({ isValid: true, value: { targetHours: 7.46 } });
  });

  it("clears the target when blank", () => {
    expect(validateWeeklyTarget("  ")).toEqual({ isValid: true, value: { targetHours: null } });
  });

  it.each(["0", "-2", "abc"])("rejects %s", (raw) => {
    expect(validateWeeklyTarget(raw)).toMatchObject({ isValid: false, fieldErrors: { targetHours: expect.any(String) } });
  });

  it("rejects more hours than a week has", () => {
    expect(validateWeeklyTarget("168.5")).toEqual({
      isValid: false,
      fieldErrors: { targetHours: "A week has 168 hours." },
    });
    expect(validateWeeklyTarget("168")).toMatchObject({ isValid: true });
  });
});
