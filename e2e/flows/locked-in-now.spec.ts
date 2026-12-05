import { expect, test, type Page } from "@playwright/test";
import { createGroup, createUser, inviteAndAccept, requireLocalSupabase, startSession, type TestUser } from "./helpers";

requireLocalSupabase();

async function createPrivateGoal(page: Page, title: string): Promise<void> {
  await page.goto("/goals/new");
  await page.getByLabel("Goal", { exact: true }).fill(title);
  await page.getByRole("radio", { name: /^Private/ }).check();
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page).toHaveURL(/\/goals$/);
}

async function sendFriendRequest(from: TestUser, to: TestUser): Promise<void> {
  await from.page.goto("/friends");
  await from.page.getByLabel("Add a friend by username").fill(`@${to.username}`);
  await from.page.getByRole("button", { name: "Send request" }).click();
  await expect(from.page.getByRole("status").filter({ hasText: `Request sent to @${to.username}.` })).toBeVisible();
}

const LOCKED_IN_WITH_TIME = /^Locked In · (<1m|\d+m)$/;

test.describe("locked in now", () => {
  test("home shows group mates and friends who are Locked In, live and with how long, never the goal", async ({
    browser,
  }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const fay = await createUser(browser, "fay", "Fay");
    const hal = await createUser(browser, "hal", "Hal");

    // Ben is in Ana's group; Fay is her friend; Hal asked to be friends but Ana hasn't answered.
    const groupPath = await createGroup(ana, "Crew");
    await inviteAndAccept(ana, ben, groupPath);
    await sendFriendRequest(fay, ana);
    await ana.page.goto("/friends");
    await ana.page.getByRole("button", { name: "Accept" }).click();
    await expect(ana.page.getByText("Fay", { exact: true })).toBeVisible();
    await sendFriendRequest(hal, ana);

    for (const [user, goal] of [
      [ben, "Ben secret goal"],
      [fay, "Fay secret goal"],
      [hal, "Hal secret goal"],
    ] as const) {
      await createPrivateGoal(user.page, goal);
    }

    await ana.page.goto("/dashboard");
    const strip = ana.page.getByRole("region", { name: "Locked in now" });
    await expect(strip.getByText("No one in your groups or friends is locked in right now.")).toBeVisible();

    // They show up without a reload, as they start.
    await startSession(hal.page);
    await startSession(ben.page);
    await expect(strip.getByRole("listitem").filter({ hasText: "Ben" }).getByText(LOCKED_IN_WITH_TIME)).toBeVisible();
    await startSession(fay.page);
    await expect(strip.getByRole("listitem").filter({ hasText: "Fay" }).getByText(LOCKED_IN_WITH_TIME)).toBeVisible();

    // Hal started before Fay, so if his status leaked it would be here by now.
    await expect(strip.getByText("Hal")).toHaveCount(0);
    await ana.page.reload();
    await expect(strip.getByRole("listitem")).toHaveCount(2);
    await expect(strip.getByText("Hal")).toHaveCount(0);
    await expect(ana.page.getByText(/secret goal/)).toHaveCount(0);

    // Group member rows show the time next to the status too.
    await ana.page.goto(groupPath);
    const benRow = ana.page
      .getByRole("region", { name: "Members", exact: true })
      .getByRole("listitem")
      .filter({ hasText: "Ben" });
    await expect(benRow.getByText(LOCKED_IN_WITH_TIME)).toBeVisible();
    await expect(ana.page.getByText("Ben secret goal")).toHaveCount(0);
  });
});
