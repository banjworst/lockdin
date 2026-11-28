import { expect, test, type Locator, type Page } from "@playwright/test";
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

function leaderboard(page: Page): Locator {
  return page.getByRole("region", { name: "Leaderboard" });
}

function row(page: Page, name: string): Locator {
  return leaderboard(page).getByRole("listitem").filter({ hasText: name });
}

test.describe("weekly leaderboard", () => {
  test("group mates see each other's weekly time, ranked, counting only goals shared to the group", async ({
    browser,
  }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Study Hall");
    await inviteAndAccept(ana, ben, groupPath);

    await createGoal(ana.page, "Security+", { group: "Study Hall" });
    await createGoal(ana.page, "Diary", "private");
    await createGoal(ben.page, "Gym", { group: "Study Hall" });

    await logTime(ana, "Security+", 60);
    await logTime(ana, "Diary", 120);
    await logTime(ben, "Gym", 30);

    // Ben sees Ana first. Her private Diary time never reaches the group.
    await ben.page.goto(groupPath);
    await expect(leaderboard(ben.page).getByText(/^This week · /)).toBeVisible();
    await expect(row(ben.page, "Ana")).toContainText("#1");
    await expect(row(ben.page, "Ana").getByText(/^1h( 0m \d+s)?$/)).toBeVisible();
    await expect(row(ben.page, "Ben (you)")).toContainText("#2");
    await expect(row(ben.page, "Ben (you)").getByText(/^30m( \d+s)?$/)).toBeVisible();
    await expect(ben.page.getByText("Diary")).toHaveCount(0);

    // Filter to one goal: only Ben's Gym time counts.
    await leaderboard(ben.page).getByLabel("Goal").selectOption({ label: "Gym · You" });
    await leaderboard(ben.page).getByRole("button", { name: "Show" }).click();
    await expect(ben.page).toHaveURL(/\?goal=/);
    await expect(row(ben.page, "Ben (you)")).toContainText("#1");
    await expect(row(ben.page, "Ana")).toContainText("–");
    await expect(row(ben.page, "Ana").getByText("0s", { exact: true })).toBeVisible();

    // The group is new, so there are no older weeks, and asking for one shows this week.
    await expect(leaderboard(ben.page).getByRole("link", { name: "← Older" })).toHaveCount(0);
    await expect(leaderboard(ben.page).getByText("← Older")).toBeVisible();
    await ben.page.goto(`${groupPath}?week=3`);
    await expect(leaderboard(ben.page).getByText(/^This week · /)).toBeVisible();

    // A running session counts live: Ben's 45 minutes so far put him first.
    await startSession(ben.page, "Gym");
    await backdateRunningSession(ben.email, 45);
    await ana.page.goto(groupPath);
    await expect(row(ana.page, "Ben")).toContainText("#1");
    await expect(row(ana.page, "Ben").getByText(/^1h 15m( \d+s)?$/)).toBeVisible();
    await expect(row(ana.page, "Ana (you)")).toContainText("#2");
    await endSession(ben.page);

    // Ana's own weekly total counts every goal, private ones included.
    await ana.page.goto("/dashboard");
    const week = ana.page.getByRole("region", { name: "This week" });
    await expect(week.getByLabel(/^Total this week: 3h 0m \d+s$/)).toBeVisible();
    const byGoal = week.getByRole("list", { name: "Time this week by goal" });
    await expect(byGoal.getByRole("listitem").first()).toContainText("Diary");
    await expect(byGoal.getByRole("listitem").filter({ hasText: "Security+" })).toBeVisible();
  });

  test("someone with no sessions sees an empty week", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const groupPath = await createGroup(ana, "Quiet Club");

    await ana.page.goto(groupPath);
    await expect(leaderboard(ana.page).getByText("No time logged this week yet.")).toBeVisible();
    await expect(row(ana.page, "Ana (you)").getByText("0s", { exact: true })).toBeVisible();

    await ana.page.goto("/dashboard");
    const week = ana.page.getByRole("region", { name: "This week" });
    await expect(week.getByText("No time logged this week yet.")).toBeVisible();
    await expect(week.getByText(/Resets Monday at midnight, Central Time$/)).toBeVisible();
  });
});
