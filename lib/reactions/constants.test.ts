import { describe, expect, it } from "vitest";
import { formatReactors, parseReactionKind, summarizeReactions } from "./constants";

describe("parseReactionKind", () => {
  it("accepts the fixed kinds only", () => {
    expect(parseReactionKind("fire")).toBe("fire");
    expect(parseReactionKind("heart")).toBeNull();
  });
});

describe("summarizeReactions", () => {
  it("counts per session and kind, and notes the viewer's own", () => {
    const rows = [
      { sessionId: "s1", userId: "ben", displayName: "Ben", kind: "clap" },
      { sessionId: "s1", userId: "me", displayName: "Me", kind: "clap" },
      { sessionId: "s1", userId: "ben", displayName: "Ben", kind: "fire" },
      { sessionId: "s2", userId: "cleo", displayName: "Cleo", kind: "target" },
      { sessionId: "s2", userId: "cleo", displayName: "Cleo", kind: "unknown" },
    ];
    const summary = summarizeReactions(rows, "me");
    expect(summary.get("s1")).toEqual({ counts: { clap: 2, fire: 1 }, mine: ["clap"], names: ["Ben", "Me"] });
    expect(summary.get("s2")).toEqual({ counts: { target: 1 }, mine: [], names: ["Cleo"] });
  });
});

describe("formatReactors", () => {
  it("names one, two, or a few and a count", () => {
    expect(formatReactors(["Ben"])).toBe("Ben");
    expect(formatReactors(["Ben", "Cleo"])).toBe("Ben and Cleo");
    expect(formatReactors(["Ben", "Cleo", "Dan"])).toBe("Ben, Cleo and 1 other");
    expect(formatReactors(["Ben", "Cleo", "Dan", "Eve"])).toBe("Ben, Cleo and 2 others");
  });
});
