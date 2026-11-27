import { describe, expect, test } from "vitest";
import { describeError } from "./errors";

describe("describeError", () => {
  test("formats an auth-style error with code, status, and message", () => {
    const error = { code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" };

    expect(describeError(error)).toBe(
      "code=over_email_send_rate_limit status=429 message=email rate limit exceeded",
    );
  });

  test("formats a standard Error by its message", () => {
    expect(describeError(new Error("boom"))).toBe("message=boom");
  });

  test("skips empty fields", () => {
    expect(describeError({ code: "23505", status: undefined, message: "" })).toBe("code=23505");
  });

  test("returns strings unchanged", () => {
    expect(describeError("plain failure")).toBe("plain failure");
  });

  test.each([
    [null, "null"],
    [undefined, "undefined"],
    [42, "42"],
  ])("stringifies non-object value %j", (value, expected) => {
    expect(describeError(value)).toBe(expected);
  });

  test("falls back when an object has no known fields", () => {
    expect(describeError({ foo: "bar" })).toBe("unknown error");
  });
});
