import { describe, expect, test } from "vitest";
import { formatDeadline, formatHours, progressPercent, secondsToHours } from "./format";

describe("formatHours", () => {
  test.each([
    [0, "0 h"],
    [1.5, "1.5 h"],
    [40, "40 h"],
    [12.345, "12.3 h"],
    [0.96, "1 h"],
  ])("formats %d as %s", (hours, expected) => {
    expect(formatHours(hours)).toBe(expected);
  });
});

describe("secondsToHours", () => {
  test("converts seconds to hours", () => {
    expect(secondsToHours(5400)).toBe(1.5);
  });
});

describe("progressPercent", () => {
  test("is null without a target", () => {
    expect(progressPercent(10, null)).toBeNull();
  });

  test("is the rounded share of the target", () => {
    expect(progressPercent(10, 40)).toBe(25);
    expect(progressPercent(1, 3)).toBe(33);
  });

  test("starts at 0", () => {
    expect(progressPercent(0, 40)).toBe(0);
  });

  test("caps at 100 when the target is passed", () => {
    expect(progressPercent(50, 40)).toBe(100);
  });
});

describe("formatDeadline", () => {
  test("formats a calendar date without shifting the day", () => {
    expect(formatDeadline("2027-03-01")).toBe("Mar 1, 2027");
    expect(formatDeadline("2026-12-31")).toBe("Dec 31, 2026");
  });
});
