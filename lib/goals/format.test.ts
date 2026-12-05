import { describe, expect, test } from "vitest";
import { floorToMinute, formatDeadline, formatDuration, formatPercent, hoursToSeconds, progressPercent } from "./format";

describe("formatDuration", () => {
  test.each([
    [0, "0m"],
    [45, "<1m"],
    [59.9, "<1m"],
    [60, "1m"],
    [725, "12m"],
    [5025, "1h 23m"],
    [144000, "40h"],
    [3605, "1h"],
    [3660, "1h 1m"],
    [7199, "1h 59m"],
    [-5, "0m"],
  ])("formats %d seconds as %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("floorToMinute", () => {
  test.each([
    [0, 0],
    [59, 0],
    [60, 60],
    [5399, 5340],
    [-3, 0],
  ])("rounds %d seconds down to %d", (seconds, expected) => {
    expect(floorToMinute(seconds)).toBe(expected);
  });
});

describe("hoursToSeconds", () => {
  test("converts a stored hours target to seconds", () => {
    expect(hoursToSeconds(1.5)).toBe(5400);
    expect(hoursToSeconds(12.35)).toBe(44460);
  });
});

describe("progressPercent", () => {
  test("is null without a target", () => {
    expect(progressPercent(10, null)).toBeNull();
  });

  test("is the exact, unrounded share of the target", () => {
    expect(progressPercent(36000, 144000)).toBe(25);
    expect(progressPercent(1, 3)).toBeCloseTo(33.333, 3);
    expect(progressPercent(5, 144000)).toBeCloseTo(0.00347, 5);
  });

  test("starts at 0", () => {
    expect(progressPercent(0, 144000)).toBe(0);
  });

  test("caps at 100 when the target is passed", () => {
    expect(progressPercent(180000, 144000)).toBe(100);
  });
});

describe("formatPercent", () => {
  test.each([
    [25, 1, "25%"],
    [33.333, 1, "33%"],
    [100, 1, "100%"],
    [10, 1, "10%"],
    [9.96, 1, "10%"],
    [9.94, 1, "9.9%"],
    [0.4, 1, "0.4%"],
    [2, 1, "2%"],
    [0.04, 5, "<0.1%"],
    [0.05, 5, "0.1%"],
    [0, 0, "0%"],
  ])("formats %d%% (%d s logged) as %s", (percent, loggedSeconds, expected) => {
    expect(formatPercent(percent, loggedSeconds)).toBe(expected);
  });
});

describe("formatDeadline", () => {
  test("formats a calendar date without shifting the day", () => {
    expect(formatDeadline("2027-03-01")).toBe("Mar 1, 2027");
    expect(formatDeadline("2026-12-31")).toBe("Dec 31, 2026");
  });
});
