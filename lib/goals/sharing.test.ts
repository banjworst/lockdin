import { describe, expect, test } from "vitest";
import { sharingLabel } from "./sharing";

describe("sharingLabel", () => {
  test("a private goal is only visible to its owner, even if groups were picked before", () => {
    expect(sharingLabel({ visibility: "private", sharedGroups: [{ name: "Gym" }] })).toBe("Only you");
  });

  test("lists the groups a shared goal appears in", () => {
    expect(sharingLabel({ visibility: "groups", sharedGroups: [{ name: "Gym" }, { name: "Study" }] })).toBe(
      "Shared to Gym, Study",
    );
  });

  test("says when a shared goal is in no groups (e.g. after leaving them all)", () => {
    expect(sharingLabel({ visibility: "groups", sharedGroups: [] })).toBe("Not shared to any group");
  });

  test("a Friends goal names friends first, then any groups", () => {
    expect(sharingLabel({ visibility: "friends", sharedGroups: [] })).toBe("Friends");
    expect(sharingLabel({ visibility: "friends", sharedGroups: [{ name: "Gym" }] })).toBe("Friends and Gym");
  });
});
