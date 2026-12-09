import { describe, expect, it } from "vitest";
import { advancedGoals, groupChampion, joinNames, readRecapWeek, recapWeekToOffer, weekChange } from "./recap";

describe("recapWeekToOffer", () => {
  // 2026-12-06 is a Sunday; 2026-12-07 a Monday.
  it("offers this week on Sunday and last week on Monday, on the user's clock", () => {
    expect(recapWeekToOffer("UTC", Date.parse("2026-12-06T12:00:00Z"))).toBe(0);
    expect(recapWeekToOffer("UTC", Date.parse("2026-12-07T12:00:00Z"))).toBe(1);
    expect(recapWeekToOffer("UTC", Date.parse("2026-12-08T12:00:00Z"))).toBeNull();
    // Monday 03:00 UTC is still Sunday evening in Chicago.
    expect(recapWeekToOffer("America/Chicago", Date.parse("2026-12-07T03:00:00Z"))).toBe(0);
  });
});

describe("readRecapWeek", () => {
  it("is last week unless it asks for this one", () => {
    expect(readRecapWeek("0")).toBe(0);
    expect(readRecapWeek("1")).toBe(1);
    expect(readRecapWeek(undefined)).toBe(1);
    expect(readRecapWeek("7")).toBe(1);
  });
});

describe("weekChange", () => {
  it("compares with the week before", () => {
    expect(weekChange(3600, 0)).toEqual({ kind: "first" });
    expect(weekChange(3630, 3600)).toEqual({ kind: "same" });
    expect(weekChange(7200, 3600)).toEqual({ kind: "up", seconds: 3600 });
    expect(weekChange(1800, 3600)).toEqual({ kind: "down", seconds: 1800 });
  });
});

describe("advancedGoals", () => {
  it("keeps goals with time, most first, and names a left group's goal", () => {
    expect(
      advancedGoals([
        { goalId: "a", title: "Bio", groupName: null, totalSeconds: 600 },
        { goalId: "b", title: null, groupName: "Crew", totalSeconds: 1200 },
        { goalId: "c", title: "Idle", groupName: null, totalSeconds: 0 },
      ]),
    ).toEqual([
      { goalId: "b", title: "Crew goal", groupName: "Crew", seconds: 1200 },
      { goalId: "a", title: "Bio", groupName: null, seconds: 600 },
    ]);
  });
});

describe("groupChampion", () => {
  const group = { id: "g", name: "Crew" };
  it("names everyone tied for first and your rank", () => {
    const rows = [
      { userId: "a", displayName: "Ana", rank: 1 },
      { userId: "b", displayName: "Ben", rank: 1 },
      { userId: "c", displayName: "Cleo", rank: 3 },
      { userId: "d", displayName: "Dan", rank: null },
    ];
    expect(groupChampion(group, rows, "b")).toEqual({
      groupId: "g",
      groupName: "Crew",
      names: ["Ana", "Ben"],
      youWon: true,
      tiedWith: ["Ana"],
      yourRank: 1,
    });
    expect(groupChampion(group, rows, "c")).toMatchObject({ youWon: false, yourRank: 3 });
    expect(groupChampion(group, rows, "d")).toMatchObject({ yourRank: null });
  });
  it("has no champion when nobody logged time", () => {
    expect(groupChampion(group, [{ userId: "a", displayName: "Ana", rank: null }], "a").names).toEqual([]);
  });
});

describe("joinNames", () => {
  it("joins names as a sentence", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["Ana"])).toBe("Ana");
    expect(joinNames(["Ana", "Ben"])).toBe("Ana and Ben");
    expect(joinNames(["Ana", "Ben", "Cleo"])).toBe("Ana, Ben and Cleo");
  });
});
