import { describe, expect, test } from "vitest";
import { liveSeconds, rankRows, secondsUntil } from "./live";

describe("liveSeconds", () => {
  test("a total with nothing running never changes", () => {
    expect(liveSeconds({ totalSeconds: 600, secondsLeft: null }, 5 * 60_000)).toBe(600);
  });

  test("adds the time since the page loaded, a whole minute at a time", () => {
    const total = { totalSeconds: 600, secondsLeft: 3600 };
    expect(liveSeconds(total, 59_999)).toBe(600);
    expect(liveSeconds(total, 60_000)).toBe(660);
    expect(liveSeconds(total, 150_000)).toBe(720);
  });

  test("stops at the check-in pause or the end of the week", () => {
    expect(liveSeconds({ totalSeconds: 600, secondsLeft: 90 }, 10 * 60_000)).toBe(690);
    expect(liveSeconds({ totalSeconds: 600, secondsLeft: 0 }, 10 * 60_000)).toBe(600);
  });

  test("ignores a clock that went backwards", () => {
    expect(liveSeconds({ totalSeconds: 600, secondsLeft: 3600 }, -60_000)).toBe(600);
  });
});

describe("secondsUntil", () => {
  test("counts whole seconds left, never below zero", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    expect(secondsUntil("2026-11-28T12:30:00.900Z", now)).toBe(1800);
    expect(secondsUntil("2026-11-28T11:00:00Z", now)).toBe(0);
    expect(secondsUntil(null, now)).toBeNull();
  });
});

describe("rankRows", () => {
  const row = (displayName: string, totalSeconds: number) => ({ displayName, username: displayName.toLowerCase(), totalSeconds });

  test("ranks by time, highest first; ties share a rank and the next rank skips", () => {
    const ranked = rankRows([row("Cy", 100), row("Ana", 300), row("Ben", 300), row("Dee", 50)]);
    expect(ranked.map((r) => [r.displayName, r.rank])).toEqual([
      ["Ana", 1],
      ["Ben", 1],
      ["Cy", 3],
      ["Dee", 4],
    ]);
  });

  test("members with no time have no rank and sort by name", () => {
    const ranked = rankRows([row("Zed", 0), row("Ana", 0), row("Ben", 10)]);
    expect(ranked.map((r) => [r.displayName, r.rank])).toEqual([
      ["Ben", 1],
      ["Ana", null],
      ["Zed", null],
    ]);
  });
});
