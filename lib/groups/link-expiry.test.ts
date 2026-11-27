import { describe, expect, test } from "vitest";
import { describeLinkExpiry } from "./link-expiry";

const NOW = new Date("2026-11-27T12:00:00Z");

function inMinutes(minutes: number): string {
  return new Date(NOW.getTime() + minutes * 60_000).toISOString();
}

describe("describeLinkExpiry", () => {
  test("a fresh 24-hour link shows 24 hours", () => {
    expect(describeLinkExpiry(inMinutes(24 * 60), NOW)).toEqual({ isExpired: false, label: "Expires in 24 hours" });
  });

  test("a link made a few seconds ago still reads 24 hours", () => {
    expect(describeLinkExpiry(inMinutes(24 * 60 - 1), NOW).label).toBe("Expires in 24 hours");
  });

  test("rounds to the nearest hour", () => {
    expect(describeLinkExpiry(inMinutes(23 * 60 + 20), NOW).label).toBe("Expires in 23 hours");
    expect(describeLinkExpiry(inMinutes(23 * 60 + 40), NOW).label).toBe("Expires in 24 hours");
  });

  test("uses the singular for one hour", () => {
    expect(describeLinkExpiry(inMinutes(61), NOW).label).toBe("Expires in 1 hour");
  });

  test("switches to minutes in the last hour", () => {
    expect(describeLinkExpiry(inMinutes(59), NOW).label).toBe("Expires in 59 minutes");
  });

  test("shows at least one minute until the moment it expires", () => {
    expect(describeLinkExpiry(new Date(NOW.getTime() + 5_000).toISOString(), NOW).label).toBe(
      "Expires in 1 minute",
    );
  });

  test.each([0, -1, -60])("is expired at or after the expiry time (%i minutes)", (minutes) => {
    expect(describeLinkExpiry(inMinutes(minutes), NOW)).toEqual({ isExpired: true, label: "Expired" });
  });
});
