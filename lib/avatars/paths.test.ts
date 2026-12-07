import { describe, expect, test } from "vitest";
import { avatarPathFor, centerSquareCrop, initials, isOwnAvatarPath } from "./paths";

const ANA = "ae000000-0000-0000-0000-000000000001";

describe("avatar paths", () => {
  test("a new upload goes in the user's own folder with a fresh name", () => {
    expect(avatarPathFor(ANA, 1764979200000)).toBe(`${ANA}/1764979200000.jpg`);
  });

  test("accepts only files this app writes into the user's own folder", () => {
    expect(isOwnAvatarPath(ANA, `${ANA}/1764979200000.jpg`)).toBe(true);
    expect(isOwnAvatarPath(ANA, `be000000-0000-0000-0000-000000000002/1764979200000.jpg`)).toBe(false);
    expect(isOwnAvatarPath(ANA, `${ANA}/../other/1764979200000.jpg`)).toBe(false);
    expect(isOwnAvatarPath(ANA, `${ANA}/photo.png`)).toBe(false);
    expect(isOwnAvatarPath(ANA, `${ANA}/`)).toBe(false);
    expect(isOwnAvatarPath(ANA, "1764979200000.jpg")).toBe(false);
  });
});

describe("initials", () => {
  test.each([
    ["Ana Lopez", "AL"],
    ["ben", "B"],
    ["  Mary  Jane   Watson ", "MW"],
    ["Émile Zola", "ÉZ"],
    ["", "?"],
  ])("%j → %s", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe("centerSquareCrop", () => {
  test("crops the middle of a wide or tall photo", () => {
    expect(centerSquareCrop(4000, 3000)).toEqual({ x: 500, y: 0, size: 3000 });
    expect(centerSquareCrop(1080, 1920)).toEqual({ x: 0, y: 420, size: 1080 });
    expect(centerSquareCrop(512, 512)).toEqual({ x: 0, y: 0, size: 512 });
  });
});
