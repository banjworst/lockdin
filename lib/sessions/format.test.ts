import { describe, expect, test } from "vitest";
import {
  buildTimeline,
  dayLabel,
  endReasonLabel,
  formatFullDate,
  formatTime,
  groupByDay,
  readCursor,
  writeCursor,
} from "./format";

const ID = "9b000000-0000-0000-0000-000000000001";

describe("cursor", () => {
  test("round-trips a database timestamp exactly, microseconds included", () => {
    const cursor = { startedAt: "2026-11-28T10:00:00.123456+00:00", id: ID };
    expect(readCursor(writeCursor(cursor))).toEqual(cursor);
  });

  test.each([
    [undefined],
    [""],
    ["nonsense"],
    [`not-a-date_${ID}`],
    ["2026-11-28T10:00:00Z_not-a-uuid"],
    ["2026-11-28T10:00:00Z,id.gt.0_" + ID],
    [["2026-11-28T10:00:00Z_" + ID]],
  ])("treats %j as the first page", (value) => {
    expect(readCursor(value)).toBeNull();
  });
});

describe("formatTime", () => {
  test("uses the viewer's clock", () => {
    expect(formatTime("2026-11-28T15:05:00Z", "America/Chicago")).toBe("9:05 AM");
    expect(formatTime("2026-11-28T15:05:00Z", "UTC")).toBe("3:05 PM");
  });
});

describe("formatFullDate", () => {
  test("uses the viewer's clock", () => {
    expect(formatFullDate("2026-11-29T02:00:00Z", "America/Chicago")).toBe("Saturday, Nov 28, 2026");
  });
});

describe("dayLabel", () => {
  const now = Date.parse("2026-11-28T15:00:00Z"); // Saturday

  test("names today and yesterday", () => {
    expect(dayLabel("2026-11-28", "UTC", now)).toBe("Today");
    expect(dayLabel("2026-11-27", "UTC", now)).toBe("Yesterday");
  });

  test("shows the date otherwise, with the year only when it differs", () => {
    expect(dayLabel("2026-11-23", "UTC", now)).toBe("Mon, Nov 23");
    expect(dayLabel("2025-11-23", "UTC", now)).toBe("Sun, Nov 23, 2025");
  });

  test("today is decided on the viewer's clock", () => {
    // 2026-11-29 02:00 UTC is still Saturday evening in Chicago.
    expect(dayLabel("2026-11-28", "America/Chicago", Date.parse("2026-11-29T02:00:00Z"))).toBe("Today");
  });
});

describe("groupByDay", () => {
  test("groups sessions by the local day they started", () => {
    const now = Date.parse("2026-11-28T15:00:00Z");
    const items = [
      { startedAt: "2026-11-28T14:00:00Z" },
      { startedAt: "2026-11-28T03:00:00Z" }, // Nov 27 in Chicago
      { startedAt: "2026-11-27T20:00:00Z" },
    ];
    const groups = groupByDay(items, "America/Chicago", now);
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ["Today", 1],
      ["Yesterday", 2],
    ]);
  });
});

describe("endReasonLabel", () => {
  test("explains a session that ended at an unanswered check-in", () => {
    expect(endReasonLabel("expired")).toBe("Ended at a check-in no one answered");
    expect(endReasonLabel("stopped")).toBe("Ended");
  });
});

describe("buildTimeline", () => {
  test("puts stretches in order with the paused gaps between them", () => {
    const timeline = buildTimeline([
      { startedAt: "2026-11-28T12:30:00Z", endedAt: "2026-11-28T13:00:00Z" },
      { startedAt: "2026-11-28T10:00:00Z", endedAt: "2026-11-28T12:00:00Z" },
    ]);
    expect(timeline.map((s) => [s.kind, s.seconds])).toEqual([
      ["working", 7200],
      ["paused", 1800],
      ["working", 1800],
    ]);
  });

  test("a session never paused is one stretch", () => {
    expect(buildTimeline([{ startedAt: "2026-11-28T10:00:00Z", endedAt: "2026-11-28T10:25:00Z" }])).toEqual([
      { kind: "working", startedAt: "2026-11-28T10:00:00Z", endedAt: "2026-11-28T10:25:00Z", seconds: 1500 },
    ]);
  });

  test("no stretches gives an empty timeline", () => {
    expect(buildTimeline([])).toEqual([]);
  });
});
