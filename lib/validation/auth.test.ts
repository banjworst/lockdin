import { describe, expect, test } from "vitest";
import { validateLogIn, validatePasswordChange, validateSignUp } from "./auth";

const STRONG_PASSWORD = "Correct-h0rse";

describe("validateSignUp", () => {
  test("accepts valid credentials and normalizes the email", () => {
    const result = validateSignUp({ email: "  Sam@Example.COM ", password: STRONG_PASSWORD });

    expect(result).toEqual({
      isValid: true,
      value: { email: "sam@example.com", password: STRONG_PASSWORD },
    });
  });

  test("keeps the password exactly as typed, including case", () => {
    const result = validateSignUp({ email: "sam@example.com", password: "  MiXeD-Ca5e  " });

    expect(result.isValid && result.value.password).toBe("  MiXeD-Ca5e  ");
  });

  test("rejects a missing email", () => {
    const result = validateSignUp({ email: "  ", password: STRONG_PASSWORD });

    expect(result).toEqual({ isValid: false, fieldErrors: { email: "Enter your email." } });
  });

  test.each(["not-an-email", "a@b", "a b@c.com", `${"a".repeat(250)}@x.com`])(
    "rejects malformed email %s",
    (email) => {
      const result = validateSignUp({ email, password: STRONG_PASSWORD });

      expect(result).toEqual({
        isValid: false,
        fieldErrors: { email: "Enter a valid email address." },
      });
    },
  );

  test("rejects a weak password with a message naming what is missing", () => {
    const result = validateSignUp({ email: "sam@example.com", password: "password" });

    expect(!result.isValid && result.fieldErrors.password).toBe(
      "Password needs: an uppercase letter, a number, a special character, like ! @ # $.",
    );
  });

  test("reports email and password errors together", () => {
    const result = validateSignUp({ email: "", password: "" });

    expect(!result.isValid && Object.keys(result.fieldErrors).sort()).toEqual([
      "email",
      "password",
    ]);
  });
});

describe("validateLogIn", () => {
  test("accepts any non-empty password, even one that fails the sign-up rules", () => {
    const result = validateLogIn({ email: "sam@example.com", password: "abc" });

    expect(result.isValid).toBe(true);
  });

  test("rejects an empty password", () => {
    const result = validateLogIn({ email: "sam@example.com", password: "" });

    expect(result).toEqual({ isValid: false, fieldErrors: { password: "Enter your password." } });
  });

  test("rejects a malformed email", () => {
    const result = validateLogIn({ email: "nope", password: "abc" });

    expect(!result.isValid && result.fieldErrors.email).toBe("Enter a valid email address.");
  });
});

describe("validatePasswordChange", () => {
  const strong = "N3w-password!";

  test("accepts a current password and a new one that meets the rules", () => {
    expect(validatePasswordChange({ currentPassword: "old", newPassword: strong }).isValid).toBe(true);
  });

  test("needs the current password", () => {
    expect(validatePasswordChange({ currentPassword: "", newPassword: strong })).toEqual({
      isValid: false,
      fieldErrors: { currentPassword: "Enter your current password." },
    });
  });

  test("holds the new password to the sign-up rules", () => {
    const result = validatePasswordChange({ currentPassword: "old", newPassword: "short" });
    expect(result.isValid).toBe(false);
    expect(!result.isValid && result.fieldErrors.newPassword).toMatch(/^Password needs: /);
  });

  test("refuses reusing the current password", () => {
    expect(validatePasswordChange({ currentPassword: strong, newPassword: strong })).toEqual({
      isValid: false,
      fieldErrors: { newPassword: "Choose a password different from your current one." },
    });
  });
});
