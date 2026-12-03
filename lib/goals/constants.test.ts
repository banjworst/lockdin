import { describe, expect, test } from "vitest";
import { parseVisibility } from "./constants";

describe("parseVisibility", () => {
  test("accepts the three visibilities", () => {
    expect(parseVisibility("private")).toBe("private");
    expect(parseVisibility("groups")).toBe("groups");
    expect(parseVisibility("friends")).toBe("friends");
  });

  test("rejects anything else", () => {
    expect(parseVisibility("public")).toBeNull();
    expect(parseVisibility("")).toBeNull();
    expect(parseVisibility(null)).toBeNull();
    expect(parseVisibility(undefined)).toBeNull();
  });
});
