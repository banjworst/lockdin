import { describe, expect, test } from "vitest";
import { formatWeekRange, localDay, readWeeksAgo, weekDays, weekLabel } from "./format";

describe("readWeeksAgo", () => {
  test.each([
    ["last", 1],
    [undefined, 0],
    ["this", 0],
    ["2", 2],
    ["0", 0],
    ["-1", 0],
    ["1.5", 0],
    ["99999", 0],
    ["9999", 5200],
    [["last", "last"], 0],
  ] as const)("reads %j as %d", (value, expected) => {
    expect(readWeeksAgo(value)).toBe(expected);
  });
});

describe("weekLabel", () => {
  test.each([
    [0, "This week"],
    [1, "Last week"],
    [3, "3 weeks ago"],
  ])("labels %d as %s", (weeksAgo, expected) => {
    expect(weekLabel(weeksAgo)).toBe(expected);
  });
});

describe("localDay", () => {
  test("uses the timezone's clock, not UTC", () => {
    // 2026-11-30 05:59 UTC is still Sunday evening in Chicago.
    const at = Date.parse("2026-11-30T05:59:00Z");
    expect(localDay("America/Chicago", at)).toBe("2026-11-29");
    expect(localDay("UTC", at)).toBe("2026-11-30");
  });
});

describe("weekDays", () => {
  test("runs Monday to Sunday", () => {
    // Friday Nov 27, 2026.
    expect(weekDays("UTC", Date.parse("2026-11-27T12:00:00Z"))).toEqual({ firstDay: "2026-11-23", lastDay: "2026-11-29" });
  });

  test("a Sunday belongs to the week that began the Monday before", () => {
    expect(weekDays("UTC", Date.parse("2026-11-29T23:59:59Z"))).toEqual({ firstDay: "2026-11-23", lastDay: "2026-11-29" });
  });

  test("a Monday starts a new week", () => {
    expect(weekDays("UTC", Date.parse("2026-11-30T00:00:00Z"))).toEqual({ firstDay: "2026-11-30", lastDay: "2026-12-06" });
  });

  test("follows the timezone across the Monday reset", () => {
    const at = Date.parse("2026-11-30T05:59:00Z");
    expect(weekDays("America/Chicago", at).firstDay).toBe("2026-11-23");
    expect(weekDays("Asia/Tokyo", at).firstDay).toBe("2026-11-30");
  });

  test("goes back a week", () => {
    expect(weekDays("UTC", Date.parse("2026-11-27T12:00:00Z"), 1)).toEqual({ firstDay: "2026-11-16", lastDay: "2026-11-22" });
  });

  test("is unaffected by a DST change inside the week", () => {
    // US clocks spring forward on Sunday Mar 8, 2026.
    expect(weekDays("America/Chicago", Date.parse("2026-03-09T12:00:00Z"), 1)).toEqual({
      firstDay: "2026-03-02",
      lastDay: "2026-03-08",
    });
  });
});

describe("formatWeekRange", () => {
  test.each([
    ["2026-11-23", "2026-11-29", "Nov 23 – 29"],
    ["2026-11-30", "2026-12-06", "Nov 30 – Dec 6"],
    ["2026-12-28", "2027-01-03", "Dec 28, 2026 – Jan 3, 2027"],
  ])("formats %s to %s as %s", (first, last, expected) => {
    expect(formatWeekRange(first, last)).toBe(expected);
  });
});
