import { describe, expect, it } from "vitest";
import { fitWithin, isOwnProofPath, proofPathFor } from "./paths";

const USER = "a3000000-0000-0000-0000-000000000001";
const SESSION = "73000000-0000-0000-0000-000000000001";

describe("proof paths", () => {
  it("builds a path in the user's folder, named for the session", () => {
    expect(proofPathFor(USER, SESSION, 1765000000000)).toBe(`${USER}/${SESSION}-1765000000000.jpg`);
  });

  it("accepts only this session's files in the user's own folder", () => {
    expect(isOwnProofPath(USER, SESSION, proofPathFor(USER, SESSION, 1765000000000))).toBe(true);
    expect(isOwnProofPath("someone-else", SESSION, proofPathFor(USER, SESSION, 1765000000000))).toBe(false);
    expect(isOwnProofPath(USER, "other-session", proofPathFor(USER, SESSION, 1765000000000))).toBe(false);
    expect(isOwnProofPath(USER, SESSION, `${USER}/${SESSION}-1765000000000.png`)).toBe(false);
    expect(isOwnProofPath(USER, SESSION, `${USER}/x/${SESSION}-1765000000000.jpg`)).toBe(false);
    expect(isOwnProofPath(USER, SESSION, `${USER}/${SESSION}-../../1765000000000.jpg`)).toBe(false);
  });
});

describe("fitWithin", () => {
  it("leaves small images alone", () => {
    expect(fitWithin({ width: 800, height: 600 }, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("shrinks the longest side to fit, keeping the shape", () => {
    expect(fitWithin({ width: 4032, height: 3024 }, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin({ width: 3024, height: 4032 }, 1600)).toEqual({ width: 1200, height: 1600 });
  });
});
