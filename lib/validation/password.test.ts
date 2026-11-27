import { describe, expect, test } from "vitest";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  newPasswordError,
  unmetPasswordRules,
} from "./password";

const STRONG = "Lockd1n!";

function unmetIds(password: string): string[] {
  return unmetPasswordRules(password).map((rule) => rule.id);
}

describe("unmetPasswordRules", () => {
  test("is empty for a password that meets every rule", () => {
    expect(unmetIds(STRONG)).toEqual([]);
  });

  test("reports every rule for an empty password", () => {
    expect(unmetIds("")).toEqual(["length", "lowercase", "uppercase", "number", "special"]);
  });

  test.each([
    ["no uppercase", "lockd1n!", "uppercase"],
    ["no lowercase", "LOCKD1N!", "lowercase"],
    ["no number", "Lockdin!", "number"],
    ["no special character", "Lockd1nn", "special"],
    ["too short", "Lo1!", "length"],
  ])("flags %s", (_label, password, expectedRule) => {
    expect(unmetIds(password)).toEqual([expectedRule]);
  });

  test("treats letter case as distinct requirements", () => {
    expect(unmetIds("abcdefg1!")).toContain("uppercase");
    expect(unmetIds("ABCDEFG1!")).toContain("lowercase");
  });

  test.each(["!", "@", "#", "$", "%", "^", "&", "*", "-", "_", "[", "]", "\\", "~", "`"])(
    "accepts %s as a special character",
    (symbol) => {
      expect(unmetIds(`Lockd1nn${symbol}`)).toEqual([]);
    },
  );

  test("does not count spaces or accented letters as special characters", () => {
    expect(unmetIds("Lockd1n é")).toContain("special");
  });

  test("accepts a password exactly at the minimum length", () => {
    expect(STRONG).toHaveLength(PASSWORD_MIN_LENGTH);
    expect(unmetIds(STRONG)).toEqual([]);
  });
});

describe("newPasswordError", () => {
  test("is undefined for a strong password", () => {
    expect(newPasswordError(STRONG)).toBeUndefined();
  });

  test("lists every missing requirement in one message", () => {
    expect(newPasswordError("lockdin")).toBe(
      "Password needs: at least 8 characters, an uppercase letter, a number, a special character, like ! @ # $.",
    );
  });

  test("rejects passwords over the maximum length", () => {
    expect(newPasswordError(`${STRONG}${"a".repeat(PASSWORD_MAX_LENGTH)}`)).toBe(
      `Use at most ${PASSWORD_MAX_LENGTH} characters.`,
    );
  });

  test("accepts a strong password exactly at the maximum length", () => {
    expect(newPasswordError(STRONG.padEnd(PASSWORD_MAX_LENGTH, "a"))).toBeUndefined();
  });
});
