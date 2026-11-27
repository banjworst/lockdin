import { describe, expect, test } from "vitest";
import { readString, toResult } from "./shared";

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
