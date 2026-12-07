import { describe, expect, test } from "vitest";
import { DISPLAY_NAME_MAX_LENGTH, canonicalTimezone, validateProfile, validateProfileSettings } from "./profile";

const VALID_INPUT = { username: "sam_k", displayName: "Sam K", timezone: "America/Chicago" };

describe("canonicalTimezone", () => {
  test.each(["America/New_York", "Europe/London", "Asia/Tokyo", "UTC"])(
    "accepts IANA timezone %s",
    (timezone) => {
      expect(canonicalTimezone(timezone)).toBe(timezone);
    },
  );

  test("trims surrounding whitespace", () => {
    expect(canonicalTimezone("  Europe/Paris ")).toBe("Europe/Paris");
  });

  test.each(["", "   ", "Mars/Olympus", "Not a zone"])("rejects %j", (timezone) => {
    expect(canonicalTimezone(timezone)).toBeNull();
  });
});

describe("validateProfile", () => {
  test("accepts valid input", () => {
    expect(validateProfile(VALID_INPUT)).toEqual({ isValid: true, value: VALID_INPUT });
  });

  test("lowercases and trims the username, and trims the display name", () => {
    const result = validateProfile({ ...VALID_INPUT, username: "  Sam_K ", displayName: "  Sam K  " });

    expect(result).toEqual({
      isValid: true,
      value: { ...VALID_INPUT, username: "sam_k", displayName: "Sam K" },
    });
  });

  test.each(["ab", "a".repeat(21), "sam-k", "sam k", "sam.k", "sám"])(
    "rejects username %j",
    (username) => {
      const result = validateProfile({ ...VALID_INPUT, username });

      expect(!result.isValid && result.fieldErrors.username).toMatch(/3-20 lowercase/);
    },
  );

  test("accepts usernames at both length limits", () => {
    expect(validateProfile({ ...VALID_INPUT, username: "abc" }).isValid).toBe(true);
    expect(validateProfile({ ...VALID_INPUT, username: "a".repeat(20) }).isValid).toBe(true);
  });

  test("rejects a blank display name", () => {
    const result = validateProfile({ ...VALID_INPUT, displayName: "   " });

    expect(!result.isValid && result.fieldErrors.displayName).toBe("Enter a display name.");
  });

  test("rejects a display name over the maximum length", () => {
    const result = validateProfile({
      ...VALID_INPUT,
      displayName: "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1),
    });

    expect(!result.isValid && result.fieldErrors.displayName).toMatch(/at most/);
  });

  test("rejects an unknown timezone", () => {
    const result = validateProfile({ ...VALID_INPUT, timezone: "Mars/Olympus" });

    expect(!result.isValid && result.fieldErrors.timezone).toBe("Choose a valid timezone.");
  });
});

describe("validateProfileSettings", () => {
  test("trims the display name and canonicalizes the timezone", () => {
    expect(validateProfileSettings({ displayName: "  Ana  ", timezone: "america/chicago" })).toEqual({
      isValid: true,
      value: { displayName: "Ana", timezone: "America/Chicago" },
    });
  });

  test("needs a display name of at most 50 characters", () => {
    expect(validateProfileSettings({ displayName: " ", timezone: "UTC" })).toEqual({
      isValid: false,
      fieldErrors: { displayName: "Enter a display name." },
    });
    expect(validateProfileSettings({ displayName: "a".repeat(51), timezone: "UTC" })).toEqual({
      isValid: false,
      fieldErrors: { displayName: "Use at most 50 characters." },
    });
  });

  test("refuses unknown timezones", () => {
    expect(validateProfileSettings({ displayName: "Ana", timezone: "Mars/Olympus" })).toEqual({
      isValid: false,
      fieldErrors: { timezone: "Choose a valid timezone." },
    });
  });
});
