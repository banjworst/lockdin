import { describe, expect, test } from "vitest";
import { safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  test.each(["/dashboard", "/groups/123?tab=feed", "/"])("accepts local path %s", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  test.each([
    ["missing value", null],
    ["undefined", undefined],
    ["empty string", ""],
    ["absolute URL", "https://evil.com"],
    ["protocol-relative URL", "//evil.com"],
    ["backslash trick", "/\\evil.com"],
    ["tab trick", "/\t/evil.com"],
    ["newline trick", "/\n/evil.com"],
    ["relative path", "dashboard"],
    ["javascript URL", "javascript:alert(1)"],
  ])("rejects %s", (_label, value) => {
    expect(safeNextPath(value)).toBeNull();
  });
});
