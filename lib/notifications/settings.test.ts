import { describe, expect, it } from "vitest";
import { hourLabel, parseHour, quietHoursLabel } from "./settings";

describe("notification settings helpers", () => {
  it("labels hours on a 12-hour clock", () => {
    expect(hourLabel(0)).toBe("12 AM");
    expect(hourLabel(8)).toBe("8 AM");
    expect(hourLabel(12)).toBe("12 PM");
    expect(hourLabel(22)).toBe("10 PM");
  });

  it("parses hours 0-23 only", () => {
    expect(parseHour("0")).toBe(0);
    expect(parseHour("23")).toBe(23);
    expect(parseHour("24")).toBeNull();
    expect(parseHour("-1")).toBeNull();
    expect(parseHour("8.5")).toBeNull();
    expect(parseHour("")).toBeNull();
  });

  it("describes quiet hours", () => {
    expect(quietHoursLabel(22, 8)).toBe("Quiet from 10 PM to 8 AM");
    expect(quietHoursLabel(0, 0)).toBe("No quiet hours");
  });
});
