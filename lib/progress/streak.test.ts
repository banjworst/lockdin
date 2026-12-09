import { describe, expect, it } from "vitest";
import { computeStreak, type StreakDay } from "./streak";

const TODAY = "2026-12-09";

function active(...days: string[]): StreakDay[] {
  return days.map((day) => ({ day, kind: "active" }));
}

function resting(...days: string[]): StreakDay[] {
  return days.map((day) => ({ day, kind: "resting" }));
}

describe("computeStreak", () => {
  it("is zero with no days", () => {
    expect(computeStreak([], TODAY)).toEqual({ current: 0, best: 0, doneToday: false, paused: false, atRisk: false });
  });

  it("counts consecutive days ending today", () => {
    const streak = computeStreak(active("2026-12-07", "2026-12-08", "2026-12-09"), TODAY);
    expect(streak).toMatchObject({ current: 3, doneToday: true, atRisk: false });
  });

  it("keeps a streak through yesterday alive, but at risk, until today is over", () => {
    const streak = computeStreak(active("2026-12-07", "2026-12-08"), TODAY);
    expect(streak).toMatchObject({ current: 2, doneToday: false, atRisk: true });
  });

  it("is broken by a missed day", () => {
    const streak = computeStreak(active("2026-12-05", "2026-12-06", "2026-12-08", "2026-12-09"), TODAY);
    expect(streak.current).toBe(2);
    expect(streak.best).toBe(2);
  });

  it("is over when yesterday was missed", () => {
    expect(computeStreak(active("2026-12-06", "2026-12-07"), TODAY)).toMatchObject({ current: 0, atRisk: false });
  });

  it("skips Resting days without breaking or adding", () => {
    const days = [...active("2026-12-04", "2026-12-05"), ...resting("2026-12-06", "2026-12-07"), ...active("2026-12-08")];
    expect(computeStreak(days, TODAY)).toMatchObject({ current: 3, atRisk: true });
  });

  it("is paused, not at risk, while Resting today", () => {
    const days = [...active("2026-12-07", "2026-12-08"), ...resting("2026-12-09")];
    expect(computeStreak(days, TODAY)).toMatchObject({ current: 2, paused: true, atRisk: false });
  });

  it("counts a day with both time and Resting as a worked day", () => {
    const days = [...active("2026-12-08", "2026-12-09"), ...resting("2026-12-09")];
    expect(computeStreak(days, TODAY)).toMatchObject({ current: 2, doneToday: true, paused: false });
  });

  it("remembers the best streak", () => {
    const days = active("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-09");
    expect(computeStreak(days, TODAY)).toMatchObject({ current: 1, best: 4 });
  });

  it("crosses month and year ends", () => {
    const streak = computeStreak(active("2026-12-30", "2026-12-31", "2027-01-01"), "2027-01-01");
    expect(streak.current).toBe(3);
  });

  it("ignores days in the future", () => {
    expect(computeStreak(active("2026-12-10"), TODAY)).toMatchObject({ current: 0, best: 0 });
  });
});
