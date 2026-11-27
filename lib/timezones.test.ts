import { describe, expect, test } from "vitest";
import { US_TIMEZONES, otherTimezones, timezoneLabel } from "./timezones";

describe("US_TIMEZONES", () => {
  test("lists Eastern, Central, Mountain, Pacific in order", () => {
    expect(US_TIMEZONES.map((zone) => zone.label)).toEqual([
      "Eastern Time",
      "Central Time",
      "Mountain Time",
      "Pacific Time",
    ]);
  });

  test("uses timezone ids the runtime recognizes", () => {
    for (const zone of US_TIMEZONES) {
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: zone.id })).not.toThrow();
    }
  });
});

describe("timezoneLabel", () => {
  test.each([
    ["America/New_York", "Eastern Time"],
    ["America/Chicago", "Central Time"],
    ["America/Denver", "Mountain Time"],
    ["America/Los_Angeles", "Pacific Time"],
  ])("names %s as %s", (id, label) => {
    expect(timezoneLabel(id)).toBe(label);
  });

  test("shows other timezones by IANA name with spaces", () => {
    expect(timezoneLabel("America/Puerto_Rico")).toBe("America/Puerto Rico");
    expect(timezoneLabel("UTC")).toBe("UTC");
  });
});

describe("otherTimezones", () => {
  const ALL = ["America/Chicago", "America/Phoenix", "Europe/London", "America/New_York"];

  test("removes the US zones that are already listed first", () => {
    expect(otherTimezones(ALL, "Europe/London")).toEqual(["America/Phoenix", "Europe/London"]);
  });

  test("adds the device timezone when the list lacks it", () => {
    expect(otherTimezones(ALL, "Asia/Calcutta")).toEqual([
      "Asia/Calcutta",
      "America/Phoenix",
      "Europe/London",
    ]);
  });

  test("does not duplicate a device timezone that is a US zone", () => {
    expect(otherTimezones(["Europe/London"], "America/Chicago")).toEqual(["Europe/London"]);
  });
});
