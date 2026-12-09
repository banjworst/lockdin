import { expect, test, type Page } from "@playwright/test";
import {
  backdateRunningSession,
  createGroup,
  createUser,
  endSession,
  inviteAndAccept,
  requireLocalSupabase,
  startSession,
  type TestUser,
} from "./helpers";

requireLocalSupabase();

async function createGoal(page: Page, title: string, share: { group: string } | "private"): Promise<void> {
  await page.goto("/goals/new");
  await page.getByLabel("Goal", { exact: true }).fill(title);
  if (share === "private") {
    await page.getByRole("radio", { name: /^Private/ }).check();
  } else {
    await page.getByRole("radio", { name: /^Groups/ }).check();
    await page.getByRole("checkbox", { name: share.group }).check();
  }
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page).toHaveURL(/\/goals$/);
}

/** Logs a finished session of about `minutes` on a goal (backdated, so no waiting). */
async function logTime(user: TestUser, goalTitle: string, minutes: number): Promise<void> {
  await startSession(user.page, goalTitle);
  await backdateRunningSession(user.email, minutes);
  await endSession(user.page);
}

test.describe("session history", () => {
  test("you see all your sessions; group mates see only those on goals shared to the group", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const cleo = await createUser(browser, "cleo", "Cleo");
    const groupPath = await createGroup(ana, "Study Hall");
    await inviteAndAccept(ana, ben, groupPath);

    await createGoal(ana.page, "Security+", { group: "Study Hall" });
    await createGoal(ana.page, "Diary", "private");
    await logTime(ana, "Security+", 60);
    await logTime(ana, "Diary", 30);

    // Ana's own history has both, under Today.
    await ana.page.getByRole("link", { name: "You", exact: true }).click();
    await ana.page.getByRole("link", { name: /^History/ }).click();
    await expect(ana.page).toHaveURL(/\/sessions$/);
    const today = ana.page.getByRole("region", { name: "Today" });
    await expect(today.getByRole("link", { name: /Diary/ })).toBeVisible();
    await expect(today.getByRole("link", { name: /Security\+/ })).toContainText("1h");

    // Ben sees Ana's Security+ session on the group page, never her Diary.
    await ben.page.goto(groupPath);
    const recent = ben.page.getByRole("region", { name: "Activity" });
    const shared = recent.getByRole("link", { name: /Logged 1h on Security\+/ });
    await expect(shared).toBeVisible();
    await expect(recent.getByText("Diary")).toHaveCount(0);

    // Its detail page shows the time logged and the timeline.
    await shared.click();
    await expect(ben.page).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/);
    const sessionUrl = ben.page.url();
    await expect(ben.page.getByRole("heading", { name: "Security+" })).toBeVisible();
    await expect(ben.page.getByText(/^Ana \(@ana_/)).toBeVisible();
    await expect(ben.page.getByRole("region", { name: "Timeline" }).getByText("Locked In")).toBeVisible();

    // Someone outside the group can't open it.
    await cleo.page.goto(sessionUrl);
    await expect(cleo.page.getByText(/could not be found|not found/i).first()).toBeVisible();
    await expect(cleo.page.getByRole("heading", { name: "Security+" })).toHaveCount(0);
  });
});
