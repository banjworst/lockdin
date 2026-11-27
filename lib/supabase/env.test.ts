import { describe, expect, test } from "vitest";
import { parseSupabaseEnv } from "./env";

const VALID = { url: "https://abc.supabase.co", publishableKey: "sb_publishable_123" };

describe("parseSupabaseEnv", () => {
  test("returns valid settings", () => {
    expect(parseSupabaseEnv(VALID)).toEqual(VALID);
  });

  test("trims values and strips trailing slashes from the URL", () => {
    const result = parseSupabaseEnv({ url: " https://abc.supabase.co// ", publishableKey: " key " });

    expect(result).toEqual({ url: "https://abc.supabase.co", publishableKey: "key" });
  });

  test("throws when the URL is missing", () => {
    expect(() => parseSupabaseEnv({ ...VALID, url: undefined })).toThrow(
      /Missing NEXT_PUBLIC_SUPABASE_URL/,
    );
  });

  test("throws when the key is missing", () => {
    expect(() => parseSupabaseEnv({ ...VALID, publishableKey: "  " })).toThrow(
      /Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  test("throws when the URL is not a URL", () => {
    expect(() => parseSupabaseEnv({ ...VALID, url: "not a url" })).toThrow(/not a valid URL/);
  });
});
