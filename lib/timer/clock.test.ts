import { describe, expect, test } from "vitest";
import { formatClock, viewTimer, type OpenSession } from "./clock";
import { CHECK_IN_SECONDS } from "./constants";

const START = Date.parse("2027-01-04T15:00:00Z");

function session(overrides: Partial<OpenSession> = {}): OpenSession {
  return {
    id: "s1",
    goalId: "g1",
    goalTitle: "Security+",
    startedAt: new Date(START).toISOString(),
    runningSince: new Date(START).toISOString(),
    pausedAt: null,
    durationSeconds: 0,
    ...overrides,
  };
}

describe("viewTimer", () => {
  test("counts seconds since the session started", () => {
    expect(viewTimer(session(), START + 90_000)).toEqual({
      phase: "running",
      elapsedSeconds: 90,
      secondsUntilCheckIn: CHECK_IN_SECONDS - 90,
    });
  });

  test("adds the time from earlier stretches after a resume", () => {
    const resumed = session({ durationSeconds: 7200, runningSince: new Date(START + 3 * 3600_000).toISOString() });

    expect(viewTimer(resumed, START + 3 * 3600_000 + 60_000).elapsedSeconds).toBe(7260);
  });

  test("pauses at exactly 2 hours of running, counting the full 2 hours", () => {
    expect(viewTimer(session(), START + CHECK_IN_SECONDS * 1000)).toEqual({
      phase: "paused",
      elapsedSeconds: CHECK_IN_SECONDS,
      secondsUntilCheckIn: null,
    });
  });

  test("stops counting after the pause, however long the user is away", () => {
    expect(viewTimer(session(), START + 10 * 3600_000).elapsedSeconds).toBe(CHECK_IN_SECONDS);
  });

  test("keeps running one second before the check-in", () => {
    const view = viewTimer(session(), START + (CHECK_IN_SECONDS - 1) * 1000);

    expect(view).toMatchObject({ phase: "running", secondsUntilCheckIn: 1 });
  });

  test("shows a session the server already paused with its stored time", () => {
    const paused = session({ runningSince: null, pausedAt: new Date(START).toISOString(), durationSeconds: 7200 });

    expect(viewTimer(paused, START + 999_000)).toEqual({ phase: "paused", elapsedSeconds: 7200, secondsUntilCheckIn: null });
  });

  test("never shows negative time when the device clock is behind the server", () => {
    expect(viewTimer(session(), START - 5000).elapsedSeconds).toBe(0);
  });
});

describe("formatClock", () => {
  test.each([
    [0, "0:00:00"],
    [5, "0:00:05"],
    [65, "0:01:05"],
    [3600, "1:00:00"],
    [5025, "1:23:45"],
    [36_000, "10:00:00"],
    [-3, "0:00:00"],
    [59.9, "0:00:59"],
  ])("formats %d seconds as %s", (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});
