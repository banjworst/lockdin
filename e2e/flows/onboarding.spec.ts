import { expect, test } from "@playwright/test";
import { completeOnboarding, requireLocalSupabase, TEST_PASSWORD, timer } from "./helpers";

requireLocalSupabase();

test.describe("onboarding", () => {
  test("three steps: profile, a first goal, then groups and friends", async ({ browser }) => {
    const page = await (await browser.newContext()).newPage();
    const username = `newb_${Date.now().toString(36)}`.slice(0, 20);
    await page.goto("/signup");
    await page.getByLabel("Email").fill(`${username}@test.dev`);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText("Step 1 of 3")).toBeVisible();
    await completeOnboarding(page, username, "Newbie");

    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByText("Step 2 of 3")).toBeVisible();
    await page.getByLabel("Goal", { exact: true }).fill("Spanish");
    await page.getByLabel("Target hours (optional)").fill("100");
    await page.getByRole("button", { name: "Create goal" }).click();

    await expect(page).toHaveURL(/\/welcome\/together$/);
    await expect(page.getByText("Step 3 of 3")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Create a group/ })).toHaveAttribute("href", "/groups/new");
    await page.getByRole("link", { name: "Go to Home" }).click();

    // The new goal is ready in the timer.
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(timer(page).getByLabel("Goal for this session")).toHaveValue(/.+/);
    await expect(timer(page).getByRole("option", { name: "Spanish" })).toBeAttached();
  });

  test("the first goal can be skipped", async ({ browser }) => {
    const page = await (await browser.newContext()).newPage();
    const username = `skip_${Date.now().toString(36)}`.slice(0, 20);
    await page.goto("/signup");
    await page.getByLabel("Email").fill(`${username}@test.dev`);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await completeOnboarding(page, username, "Skipper");
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole("link", { name: "Skip for now" }).click();
    await expect(page).toHaveURL(/\/welcome\/together$/);
  });
});
