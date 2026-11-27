import { expect, test, type Page } from "@playwright/test";
import { createUser, inviteAndAccept, requireLocalSupabase } from "./helpers";

requireLocalSupabase();

async function createGroupWithMode(page: Page, name: string, mode: "Individual goals" | "One common goal"): Promise<string> {
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await expect(page.getByLabel("Timezone")).toBeEnabled();
  await page.getByRole("radio", { name: new RegExp(`^${mode}`) }).check();
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  return new URL(page.url()).pathname;
}

async function setGroupMode(page: Page, mode: "Individual goals" | "One common goal"): Promise<void> {
  await page.getByRole("button", { name: "Edit group" }).click();
  await page.getByRole("radio", { name: new RegExp(`^${mode}`) }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Group updated." })).toBeVisible();
}

test.describe("group goal modes", () => {
  test("new groups default to individual goals", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await ana.page.goto("/groups/new");

    await expect(ana.page.getByRole("radio", { name: /^Individual goals/ })).toBeChecked();
  });

  test("in a common-goal group, the admin sets one goal everyone sees", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroupWithMode(ana.page, "Team Sec+", "One common goal");

    await expect(ana.page.getByRole("heading", { name: "Common goal" })).toBeVisible();
    await ana.page.getByRole("button", { name: "Set common goal" }).click();
    await ana.page.getByRole("textbox", { name: "Common goal" }).fill("Security+ as a team");
    await ana.page.getByLabel("Group target hours (optional)").fill("500");
    await ana.page.getByRole("button", { name: "Save common goal" }).click();
    await expect(ana.page.getByRole("status").filter({ hasText: "Common goal saved." })).toBeVisible();

    await inviteAndAccept(ana, ben, groupPath);
    const section = ben.page.getByRole("region", { name: "Common goal" });
    await expect(section.getByText("Security+ as a team")).toBeVisible();
    await expect(section.getByText("0 h of 500 h · 0%")).toBeVisible();
    await expect(ben.page.getByRole("button", { name: "Edit common goal" })).toHaveCount(0);
    // The common goal is the group's, so it is not on Ben's personal goals page.
    await ben.page.goto("/goals");
    await expect(ben.page.getByText("Security+ as a team").filter({ visible: true })).toHaveCount(0);
  });

  test("switching to a common goal hides members' goals; switching back restores them", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroupWithMode(ana.page, "Book Club", "Individual goals");
    await inviteAndAccept(ana, ben, groupPath);

    await ben.page.goto("/goals/new");
    await ben.page.getByLabel("Goal", { exact: true }).fill("Read 12 books");
    await ben.page.getByRole("checkbox", { name: "Book Club" }).check();
    await ben.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ben.page).toHaveURL(/\/goals$/);

    await ana.page.goto(groupPath);
    const memberGoals = ana.page.getByRole("region", { name: "Members' goals" });
    await expect(memberGoals.getByRole("heading", { name: "Ben", exact: true })).toBeVisible();
    await expect(memberGoals.getByText("Read 12 books")).toBeVisible();

    await setGroupMode(ana.page, "One common goal");
    await expect(ana.page.getByRole("heading", { name: "Common goal" })).toBeVisible();
    await expect(ana.page.getByText("Read 12 books").filter({ visible: true })).toHaveCount(0);

    // Ben's goal form shows the group as unavailable but keeps his earlier pick.
    await ben.page.getByRole("link", { name: /Read 12 books/ }).click();
    await expect(ben.page.getByText("(uses a common goal)")).toBeVisible();
    await ben.page.getByRole("button", { name: "Save changes" }).click();
    await expect(ben.page).toHaveURL(/\/goals$/);

    await ana.page.reload();
    await setGroupMode(ana.page, "Individual goals");
    await expect(ana.page.getByRole("region", { name: "Members' goals" }).getByText("Read 12 books")).toBeVisible();
  });
});
