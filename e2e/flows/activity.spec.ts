import { expect, test } from "@playwright/test";
import {
  backdateRunningSession,
  createGroup,
  createUser,
  endSession,
  inviteAndAccept,
  requireLocalSupabase,
  startSession,
} from "./helpers";

requireLocalSupabase();

test.describe("activity feed", () => {
  test("group mates' sessions show in Activity and on the group page, and can be cheered there", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Feed Crew");
    await inviteAndAccept(ana, ben, groupPath);

    await ben.page.goto("/activity");
    await expect(ben.page.getByText(/^Nothing here yet/)).toBeVisible();

    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Calculus");
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await ana.page.getByRole("checkbox", { name: "Feed Crew" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);
    await startSession(ana.page, "Calculus");
    await backdateRunningSession(ana.email, 45);
    await endSession(ana.page);

    // Ben's feed.
    await ben.page.reload();
    const feed = ben.page.getByRole("list", { name: "Activity" });
    const entry = feed.getByRole("listitem").filter({ hasText: "Calculus" });
    await expect(entry.getByText("Ana", { exact: true })).toBeVisible();
    await expect(entry.getByRole("link", { name: "Logged 45m on Calculus" })).toBeVisible();
    await entry.getByRole("button", { name: "Fire" }).click();
    await expect(entry.getByRole("button", { name: "Fire, 1" })).toHaveAttribute("aria-pressed", "true");

    // Ana sees it as hers on the group page, with Ben's cheer.
    await ana.page.goto(groupPath);
    const groupFeed = ana.page.getByRole("region", { name: "Activity" });
    const mine = groupFeed.getByRole("listitem").filter({ hasText: "Calculus" });
    await expect(mine.getByText("You", { exact: true })).toBeVisible();
    await expect(mine.getByTestId("reactions")).toContainText("Cheers from Ben");
  });
});
