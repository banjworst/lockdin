import { describe, expect, test } from "vitest";
import { isUuid, readString, toResult } from "./shared";

describe("readString", () => {
  test("returns a text field's value", () => {
    const formData = new FormData();
    formData.set("email", "sam@example.com");

    expect(readString(formData, "email")).toBe("sam@example.com");
  });

  test("returns an empty string for a missing field", () => {
    expect(readString(new FormData(), "email")).toBe("");
  });

  test("returns an empty string for a file upload", () => {
    const formData = new FormData();
    formData.set("email", new Blob(["x"]), "file.txt");

    expect(readString(formData, "email")).toBe("");
  });
});

describe("toResult", () => {
  test("is valid when there are no errors", () => {
    expect(toResult({ a: 1 }, {})).toEqual({ isValid: true, value: { a: 1 } });
  });

  test("is invalid when any error exists", () => {
    expect(toResult({ a: 1 }, { a: "bad" })).toEqual({ isValid: false, fieldErrors: { a: "bad" } });
  });
});

describe("isUuid", () => {
  test("accepts a UUID in either case", () => {
    expect(isUuid("99999999-0000-0000-0000-000000000001")).toBe(true);
    expect(isUuid("A1B2C3D4-E5F6-4A7B-8C9D-0E1F2A3B4C5D")).toBe(true);
  });

  test.each(["", "not-a-uuid", "99999999-0000-0000-0000-00000000000", "'; drop table groups;--"])(
    "rejects %j",
    (value) => {
      expect(isUuid(value)).toBe(false);
    },
  );
});
