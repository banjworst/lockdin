import { describe, expect, it } from "vitest";
import { feedTimeLabel } from "./format";

const NOW = Date.parse("2026-12-09T18:00:00Z"); // noon in Chicago
const TZ = "America/Chicago";

describe("feedTimeLabel", () => {
  it("is relative within today", () => {
    expect(feedTimeLabel("2026-12-09T17:59:30Z", TZ, NOW)).toBe("Just now");
    expect(feedTimeLabel("2026-12-09T17:48:00Z", TZ, NOW)).toBe("12m ago");
    expect(feedTimeLabel("2026-12-09T15:00:00Z", TZ, NOW)).toBe("3h ago");
  });

  it("uses the day once it's an earlier day on the viewer's calendar", () => {
    // 05:00 UTC Dec 9 is 23:00 Dec 8 in Chicago.
    expect(feedTimeLabel("2026-12-09T05:00:00Z", TZ, NOW)).toBe("Yesterday");
    expect(feedTimeLabel("2026-12-06T18:00:00Z", TZ, NOW)).toBe("Sun, Dec 6");
  });
});
