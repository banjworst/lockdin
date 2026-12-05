import { expect, test, type Page } from "@playwright/test";
import { createGroup, createUser, inviteAndAccept, requireLocalSupabase } from "./helpers";

requireLocalSupabase();

interface GoalDetails {
  title: string;
  targetHours?: string;
  deadline?: string;
  visibility: "Groups" | "Private";
  groups?: string[];
}

async function fillGoalForm(page: Page, goal: GoalDetails): Promise<void> {
  await page.getByLabel("Goal", { exact: true }).fill(goal.title);
  if (goal.targetHours !== undefined) {
    await page.getByLabel("Target hours (optional)").fill(goal.targetHours);
  }
  if (goal.deadline !== undefined) {
    await page.getByLabel("Deadline (optional)").fill(goal.deadline);
  }
  await page.getByRole("radio", { name: new RegExp(`^${goal.visibility}`) }).check();
  for (const name of goal.groups ?? []) {
    await page.getByRole("checkbox", { name }).check();
  }
}

async function createGoal(page: Page, goal: GoalDetails): Promise<void> {
  await page.goto("/goals/new");
  await fillGoalForm(page, goal);
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page).toHaveURL(/\/goals$/);
}

test.describe("goals", () => {
  test("someone with no groups gets a private goal by default, with a progress bar", async ({ browser }) => {
    const solo = await createUser(browser, "solo", "Solo");
    await solo.page.goto("/goals/new");

    await expect(solo.page.getByRole("radio", { name: /^Private/ })).toBeChecked();
    await expect(solo.page.getByRole("radio", { name: /^Groups/ })).toBeDisabled();

    await solo.page.getByLabel("Goal", { exact: true }).fill("Learn Spanish");
    await solo.page.getByLabel("Target hours (optional)").fill("40");
    await solo.page.getByLabel("Deadline (optional)").fill("2027-03-01");
    await solo.page.getByRole("button", { name: "Create goal" }).click();
    await expect(solo.page).toHaveURL(/\/goals$/);

    const card = solo.page.getByRole("listitem").filter({ hasText: "Learn Spanish" });
    await expect(card.getByText("Only you", { exact: true })).toBeVisible();
    await expect(card.getByText("Due Mar 1, 2027")).toBeVisible();
    await expect(card.getByText("0m of 40h · 0%")).toBeVisible();
    await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });

  test("shared goals appear in the group; private ones never do", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Cert Crew");
    await inviteAndAccept(ana, ben, groupPath);

    await createGoal(ana.page, { title: "Security+", targetHours: "40", visibility: "Groups", groups: ["Cert Crew"] });
    await createGoal(ana.page, { title: "Secret Diary", visibility: "Private" });
    await expect(ana.page.getByText("Shared to Cert Crew")).toBeVisible();

    await ben.page.goto(groupPath);
    const goals = ben.page.getByRole("region", { name: "Members' goals" });
    await expect(goals.getByRole("heading", { name: "Ana", exact: true })).toBeVisible();
    await expect(goals.getByText("Security+")).toBeVisible();
    await expect(ben.page.getByText("Secret Diary")).toHaveCount(0);
  });

  test("making a goal private hides it from the group, and sharing restores it", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Run Club");
    await inviteAndAccept(ana, ben, groupPath);
    await createGoal(ana.page, { title: "Half Marathon", visibility: "Groups", groups: ["Run Club"] });

    await ana.page.getByRole("link", { name: /Half Marathon/ }).click();
    await ana.page.getByRole("radio", { name: /^Private/ }).check();
    await ana.page.getByRole("button", { name: "Save changes" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);

    await ben.page.goto(groupPath);
    await expect(ben.page.getByText("Half Marathon")).toHaveCount(0);

    // Switching back: the group picked earlier is still checked.
    await ana.page.getByRole("link", { name: /Half Marathon/ }).click();
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await expect(ana.page.getByRole("checkbox", { name: "Run Club" })).toBeChecked();
    await ana.page.getByRole("button", { name: "Save changes" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);

    await ben.page.reload();
    await expect(ben.page.getByRole("region", { name: "Members' goals" }).getByText("Half Marathon")).toBeVisible();
  });

  test("a shared goal needs a group, and bad input is explained", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGroup(ana, "Study Hall");
    await ana.page.goto("/goals/new");

    // A new goal starts shared to your groups; unticking them all is what's refused.
    await expect(ana.page.getByRole("checkbox", { name: "Study Hall" })).toBeChecked();
    await fillGoalForm(ana.page, { title: "GRE", visibility: "Groups" });
    await ana.page.getByRole("checkbox", { name: "Study Hall" }).uncheck();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page.getByText("Pick at least one group, or choose Friends or Private.")).toBeVisible();

    // The browser itself blocks a target over the limit (the server checks it too).
    const target = ana.page.getByLabel("Target hours (optional)");
    await target.fill("20000");
    await ana.page.getByRole("checkbox", { name: "Study Hall" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals\/new$/);
    expect(await target.evaluate((input: HTMLInputElement) => input.validity.rangeOverflow)).toBe(true);
    await expect(ana.page.getByLabel("Goal", { exact: true })).toHaveValue("GRE");
  });

  test("the owner can delete a goal after confirming", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGoal(ana.page, { title: "Old Goal", visibility: "Private" });

    await ana.page.getByRole("link", { name: /Old Goal/ }).click();
    await ana.page.getByRole("button", { name: "Delete goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals\/[0-9a-f-]{36}$/);
    await ana.page.getByRole("button", { name: "Delete permanently" }).click();

    await expect(ana.page).toHaveURL(/\/goals$/);
    // Visible text only: Next 16 keeps recently visited pages mounted but hidden (so Back is
    // instant), so the deleted goal's edit page heading is still in the DOM, just not shown.
    await expect(ana.page.getByText("Old Goal").filter({ visible: true })).toHaveCount(0);
  });
});
