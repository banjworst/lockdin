import { expect, test, type Locator, type Page } from "@playwright/test";
import { backdateRunningSession, createGroup, createUser, inviteAndAccept, requireLocalSupabase, type TestUser } from "./helpers";

requireLocalSupabase();

function timer(page: Page): Locator {
  return page.getByRole("region", { name: "Timer" });
}

async function createPrivateGoal(user: TestUser, title: string, targetHours: string): Promise<void> {
  await user.page.goto("/goals/new");
  await user.page.getByLabel("Goal", { exact: true }).fill(title);
  await user.page.getByLabel("Target hours (optional)").fill(targetHours);
  // Users in a group default to sharing; these tests want a private goal.
  await user.page.getByRole("radio", { name: /^Private/ }).check();
  await user.page.getByRole("button", { name: "Create goal" }).click();
  await expect(user.page).toHaveURL(/\/goals$/);
}

async function startSession(page: Page, goalLabel?: string): Promise<void> {
  if (goalLabel) {
    await timer(page).getByLabel("Goal for this session").selectOption({ label: goalLabel });
  }
  await timer(page).getByRole("button", { name: "Start" }).click();
  await expect(timer(page).getByText("Locked In")).toBeVisible();
}

async function endSession(page: Page): Promise<void> {
  await timer(page).getByRole("button", { name: "End session" }).click();
  await expect(timer(page).getByText("Off the Clock")).toBeVisible();
}

function memberRow(page: Page, displayName: string): Locator {
  return page
    .getByRole("region", { name: "Members" })
    .getByRole("listitem")
    .filter({ hasText: displayName, visible: true });
}

test.describe("timer", () => {
  test("one button starts and ends a session, and the time fills the goal's progress", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createPrivateGoal(ana, "Security+", "10");

    await expect(timer(ana.page).getByText("Off the Clock")).toBeVisible();
    await startSession(ana.page);
    await expect(timer(ana.page).getByText(/^0:00:0\d$/)).toBeVisible();
    await expect(timer(ana.page).getByText("Security+")).toBeVisible();

    // Pretend the session has been running for 90 minutes.
    await backdateRunningSession(ana.email, 90);
    await ana.page.reload();
    await expect(timer(ana.page).getByText(/^1:30:\d\d$/)).toBeVisible();

    // While it runs, the goal's bar includes the session in whole minutes.
    await ana.page.goto("/goals");
    await expect(ana.page.getByText("1h 30m of 10h · 15%").filter({ visible: true })).toBeVisible();

    // Ending it fills in the segment the session added.
    await endSession(ana.page);
    await expect(ana.page.getByTestId("progress-added").filter({ visible: true })).toBeVisible();
    await expect(timer(ana.page).getByRole("button", { name: "Start" })).toBeVisible();
    await ana.page.goto("/goals");
    await expect(ana.page.getByText(/^1h 30m( \d+s)? of 10h · 15%$/).filter({ visible: true })).toBeVisible();
  });

  test("after 2 hours the timer pauses and asks \"Still Lockd In?\"", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createPrivateGoal(ana, "Half Marathon", "20");
    await startSession(ana.page);

    await backdateRunningSession(ana.email, 125);
    await ana.page.reload();
    const dialog = ana.page.getByRole("alertdialog", { name: "Still Lockd In?" });
    await expect(dialog).toBeVisible();
    await expect(timer(ana.page).getByText("2:00:00", { exact: true })).toBeVisible();
    await expect(timer(ana.page).getByText("Off the Clock")).toBeVisible();

    // Yes: the same session resumes; the paused minutes do not count.
    await dialog.getByRole("button", { name: "Yes, still Lockd In" }).click();
    await expect(dialog).toBeHidden();
    await expect(timer(ana.page).getByText("Locked In")).toBeVisible();
    await expect(timer(ana.page).getByText(/^2:00:0\d$/)).toBeVisible();

    // Another 2 hours without a check-in, then No: the session ends at the pause.
    await backdateRunningSession(ana.email, 130);
    await ana.page.reload();
    await dialog.getByRole("button", { name: "No, end session" }).click();
    await expect(dialog).toBeHidden();
    await expect(timer(ana.page).getByRole("button", { name: "Start" })).toBeVisible();

    await ana.page.goto("/goals");
    await expect(ana.page.getByText(/^4h( 0m \d+s)? of 20h · 20%$/).filter({ visible: true })).toBeVisible();
  });

  test("group mates see each other's status change live", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Study Hall");
    await inviteAndAccept(ana, ben, groupPath);
    await createPrivateGoal(ana, "Journal", "5");

    await ben.page.goto(groupPath);
    await expect(memberRow(ben.page, "Ana").getByText("Off the Clock")).toBeVisible();

    // Ben's page is not reloaded: each change arrives over Realtime.
    await startSession(ana.page);
    await expect(memberRow(ben.page, "Ana").getByText("Locked In")).toBeVisible();

    await endSession(ana.page);
    await expect(memberRow(ben.page, "Ana").getByText("Off the Clock")).toBeVisible();

    await timer(ana.page).getByRole("button", { name: "Set Resting" }).click();
    await expect(timer(ana.page).getByText("Resting")).toBeVisible();
    await expect(memberRow(ben.page, "Ana").getByText("Resting")).toBeVisible();
    // A private goal's title never appears to group mates, only the status.
    await expect(ben.page.getByText("Journal")).toHaveCount(0);
  });

  test("everyone's time on a common goal adds up", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    await ana.page.goto("/groups/new");
    await ana.page.getByLabel("Group name").fill("Team Sec+");
    await expect(ana.page.getByLabel("Timezone")).toBeEnabled();
    await ana.page.getByRole("radio", { name: /^One common goal/ }).check();
    await ana.page.getByRole("button", { name: "Create group" }).click();
    await expect(ana.page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    const groupPath = new URL(ana.page.url()).pathname;
    await ana.page.getByRole("button", { name: "Set common goal" }).click();
    await ana.page.getByRole("textbox", { name: "Common goal" }).fill("Security+ together");
    await ana.page.getByLabel("Group target hours (optional)").fill("10");
    await ana.page.getByRole("button", { name: "Save common goal" }).click();
    await expect(ana.page.getByRole("status").filter({ hasText: "Common goal saved." })).toBeVisible();
    await inviteAndAccept(ana, ben, groupPath);

    for (const [user, minutes] of [[ben, 60], [ana, 30]] as const) {
      await user.page.goto(groupPath);
      await startSession(user.page, "Security+ together · Team Sec+");
      await backdateRunningSession(user.email, minutes);
      await endSession(user.page);
    }

    await ana.page.goto(groupPath);
    const section = ana.page.getByRole("region", { name: "Common goal" });
    await expect(section.getByText(/^1h 30m( \d+s)? of 10h · 15%$/)).toBeVisible();
  });
});
