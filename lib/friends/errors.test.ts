import { describe, expect, test } from "vitest";
import { GENERIC_FRIEND_ERROR, friendErrorMessage, isKnownFriendError } from "./errors";

describe("friendErrorMessage", () => {
  test("maps each friend request error to a message", () => {
    expect(friendErrorMessage("LDSLF")).toBe("That's your own username.");
    expect(friendErrorMessage("LDCON")).toBe("You're already friends.");
    expect(friendErrorMessage("LDDUP")).toBe("You already sent them a request.");
    expect(friendErrorMessage("LDRAT")).toBe("You've done that too many times this hour. Try again later.");
  });

  test("falls back to a generic message", () => {
    expect(friendErrorMessage("42501")).toBe(GENERIC_FRIEND_ERROR);
    expect(friendErrorMessage(null)).toBe(GENERIC_FRIEND_ERROR);
  });
});

describe("isKnownFriendError", () => {
  test("is true only for our codes", () => {
    expect(isKnownFriendError("LDDUP")).toBe(true);
    expect(isKnownFriendError("23505")).toBe(false);
    expect(isKnownFriendError(undefined)).toBe(false);
  });
});
