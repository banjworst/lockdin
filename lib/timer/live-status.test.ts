import { describe, expect, test } from "vitest";
import { OFF_THE_CLOCK, lockedInNow, lockedInSeconds, toLiveStatus, type LiveStatus } from "./live-status";

const NOW = Date.parse("2026-12-05T12:00:00Z");

describe("toLiveStatus", () => {
  test("reads a status row", () => {
    expect(toLiveStatus({ state: "locked_in", updated_at: "2026-12-05T11:48:00Z" })).toEqual({
      state: "locked_in",
      since: "2026-12-05T11:48:00Z",
    });
  });

  test("treats a missing row or unknown state as Off the Clock", () => {
    expect(toLiveStatus(null)).toEqual(OFF_THE_CLOCK);
    expect(toLiveStatus({ state: "napping", updated_at: null }).state).toBe("off_the_clock");
  });
});

describe("lockedInSeconds", () => {
  test("counts from when they became Locked In", () => {
    expect(lockedInSeconds({ state: "locked_in", since: "2026-12-05T11:48:00Z" }, NOW)).toBe(720);
  });

  test("is null for anyone not Locked In, or with no start", () => {
    expect(lockedInSeconds({ state: "resting", since: "2026-12-05T11:48:00Z" }, NOW)).toBeNull();
    expect(lockedInSeconds({ state: "locked_in", since: null }, NOW)).toBeNull();
    expect(lockedInSeconds(undefined, NOW)).toBeNull();
    expect(lockedInSeconds({ state: "locked_in", since: "not a date" }, NOW)).toBeNull();
  });

  test("never goes negative when the browser clock is behind", () => {
    expect(lockedInSeconds({ state: "locked_in", since: "2026-12-05T12:00:30Z" }, NOW)).toBe(0);
  });
});

describe("lockedInNow", () => {
  const people = [{ userId: "ana" }, { userId: "ben" }, { userId: "cleo" }, { userId: "dev" }];
  const statuses: Record<string, LiveStatus> = {
    ana: { state: "locked_in", since: "2026-12-05T11:50:00Z" },
    ben: { state: "off_the_clock", since: "2026-12-05T09:00:00Z" },
    cleo: { state: "locked_in", since: "2026-12-05T10:00:00Z" },
  };

  test("keeps only people Locked In, longest first", () => {
    expect(lockedInNow(people, statuses).map((person) => person.userId)).toEqual(["cleo", "ana"]);
  });

  test("is empty when no one is Locked In", () => {
    expect(lockedInNow(people, {})).toEqual([]);
  });
});
