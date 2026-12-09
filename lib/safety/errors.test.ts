import { describe, expect, it } from "vitest";
import { GENERIC_SAFETY_ERROR, isKnownSafetyError, safetyErrorMessage } from "./errors";

describe("safety errors", () => {
  it("maps known codes and falls back for others", () => {
    expect(safetyErrorMessage("LDBLK")).toBe("You can't react to this session.");
    expect(safetyErrorMessage("LDRAT")).toMatch(/too many times/);
    expect(safetyErrorMessage("XX000")).toBe(GENERIC_SAFETY_ERROR);
    expect(safetyErrorMessage(null)).toBe(GENERIC_SAFETY_ERROR);
    expect(isKnownSafetyError("LDSNF")).toBe(true);
    expect(isKnownSafetyError("42501")).toBe(false);
  });
});
