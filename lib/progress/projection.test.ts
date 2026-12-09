import { describe, expect, it } from "vitest";
import {
  calendarDate,
  daysBetween,
  MAX_PROJECTION_DAYS,
  MIN_RECENT_SECONDS,
  paceWindowDays,
  projectFinish,
  recentSeconds,
  type ProjectionInput,
} from "./projection";

const DAY_MS = 86_400_000;
const HOUR = 3600;
// Wednesday 2026-12-09, 15:00 UTC (10:00 in Chicago).
const NOW = Date.parse("2026-12-09T15:00:00Z");

function input(overrides: Partial<ProjectionInput> = {}): ProjectionInput {
  return {
    targetSeconds: 40 * HOUR,
    totalSeconds: 10 * HOUR,
    recentSeconds: 28 * HOUR,
    goalCreatedAtMs: NOW - 60 * DAY_MS,
    asOfMs: NOW,
    deadline: null,
    timezone: "America/Chicago",
    ...overrides,
  };
}

describe("paceWindowDays", () => {
  it("uses 28 days for an older goal", () => {
    expect(paceWindowDays(NOW - 90 * DAY_MS, NOW)).toBe(28);
  });

  it("uses the goal's age when it is between 7 and 28 days", () => {
    expect(paceWindowDays(NOW - 12.2 * DAY_MS, NOW)).toBe(13);
  });

  it("never averages over fewer than 7 days", () => {
    expect(paceWindowDays(NOW - 2 * 3_600_000, NOW)).toBe(7);
    expect(paceWindowDays(NOW + DAY_MS, NOW)).toBe(7);
  });
});

describe("recentSeconds", () => {
  it("counts stretches fully inside the window", () => {
    const stretches = [{ startedAtMs: NOW - 2 * DAY_MS, endedAtMs: NOW - 2 * DAY_MS + HOUR * 1000 }];
    expect(recentSeconds(stretches, 7, NOW)).toBe(HOUR);
  });

  it("clips a stretch that started before the window", () => {
    const windowStart = NOW - 7 * DAY_MS;
    const stretches = [{ startedAtMs: windowStart - 30 * 60_000, endedAtMs: windowStart + 30 * 60_000 }];
    expect(recentSeconds(stretches, 7, NOW)).toBe(30 * 60);
  });

  it("ignores stretches entirely before the window or after now", () => {
    const stretches = [
      { startedAtMs: NOW - 10 * DAY_MS, endedAtMs: NOW - 9 * DAY_MS },
      { startedAtMs: NOW + 1000, endedAtMs: NOW + HOUR * 1000 },
    ];
    expect(recentSeconds(stretches, 7, NOW)).toBe(0);
  });
});

describe("projectFinish", () => {
  it("has nothing to project without a target", () => {
    expect(projectFinish(input({ targetSeconds: null }))).toEqual({ kind: "no-target" });
  });

  it("reports a reached target", () => {
    expect(projectFinish(input({ totalSeconds: 40 * HOUR }))).toEqual({ kind: "reached" });
  });

  it("waits for enough recent time", () => {
    expect(projectFinish(input({ recentSeconds: MIN_RECENT_SECONDS - 1 }))).toEqual({ kind: "not-enough-data" });
  });

  it("projects from the average daily pace", () => {
    // 28h over 28 days is 1h a day; 30h to go is 30 days from Dec 9.
    expect(projectFinish(input())).toEqual({ kind: "on-pace", finishDate: "2027-01-08", daysAhead: null });
  });

  it("rounds a part day up", () => {
    // 30.5h to go at 1h a day needs part of a 31st day.
    expect(projectFinish(input({ totalSeconds: 9.5 * HOUR }))).toMatchObject({ finishDate: "2027-01-09" });
  });

  it("averages a young goal over at least 7 days", () => {
    // 7h in a 2-day-old goal is 1h a day, not 3.5h.
    const projection = projectFinish(
      input({ goalCreatedAtMs: NOW - 2 * DAY_MS, recentSeconds: 7 * HOUR, totalSeconds: 7 * HOUR, targetSeconds: 17 * HOUR }),
    );
    expect(projection).toMatchObject({ finishDate: "2026-12-19" });
  });

  it("uses the timezone's calendar for today", () => {
    // 03:00 UTC on Dec 9 is still Dec 8 in Chicago.
    const late = Date.parse("2026-12-09T03:00:00Z");
    const projection = projectFinish(input({ asOfMs: late, goalCreatedAtMs: late - 60 * DAY_MS }));
    expect(projection).toMatchObject({ finishDate: "2027-01-07" });
  });

  it("says how far ahead of the deadline", () => {
    expect(projectFinish(input({ deadline: "2027-01-18" }))).toMatchObject({ daysAhead: 10 });
  });

  it("says how far behind the deadline", () => {
    expect(projectFinish(input({ deadline: "2027-01-01" }))).toMatchObject({ daysAhead: -7 });
  });

  it("gives up on a pace too slow to be useful", () => {
    const projection = projectFinish(
      input({ targetSeconds: 10_000 * HOUR, recentSeconds: MIN_RECENT_SECONDS, totalSeconds: 0 }),
    );
    expect(projection).toEqual({ kind: "too-slow" });
    expect(MAX_PROJECTION_DAYS).toBeGreaterThan(365);
  });
});

describe("calendar helpers", () => {
  it("reads the date in a timezone", () => {
    expect(calendarDate(Date.parse("2026-12-09T03:00:00Z"), "America/Chicago")).toBe("2026-12-08");
    expect(calendarDate(Date.parse("2026-12-09T03:00:00Z"), "Asia/Tokyo")).toBe("2026-12-09");
  });

  it("counts whole days across a DST change", () => {
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });
});
