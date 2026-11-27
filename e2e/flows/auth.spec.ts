import { expect, test } from "@playwright/test";
import {
  TEST_PASSWORD,
  completeOnboarding,
  createGroup,
  createUser,
  deleteAccount,
  logIn,
  requireLocalSupabase,
  signOut,
} from "./helpers";

requireLocalSupabase();

test.describe("logging in", () => {
  test("an existing user logs in straight to the dashboard, not onboarding", async ({ browser }) => {
    const sam = await createUser(browser, "sam", "Sam");
    await signOut(sam.page);

    await logIn(sam.page, sam.email);

    await expect(sam.page).toHaveURL(/\/dashboard$/);
    await expect(sam.page.getByRole("heading", { name: "Hi, Sam" })).toBeVisible();
  });

  test("a session left over from a deleted account leads to the login form", async ({ browser }) => {
    const gone = await createUser(browser, "gone", "Gone");
    await deleteAccount(gone.email);

    // Clicking "Log in" while still holding the old session.
    await gone.page.goto("/login");

    await expect(gone.page).toHaveURL(/\/login\?error=session_expired$/);
    await expect(gone.page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(gone.page.locator("form").getByRole("alert")).toContainText("no longer exists");
  });

  test("someone who signed up but skipped onboarding can sign out from onboarding", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/signup");
    await page.getByLabel("Email").fill(`skip_${Date.now()}@test.dev`);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await page.getByRole("button", { name: "Not you? Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("invite links for signed-out visitors", () => {
  async function createLink(browser: import("@playwright/test").Browser): Promise<string> {
    const ana = await createUser(browser, "ana", "Ana");
    await createGroup(ana, "Exam Prep");
    await ana.page.getByRole("button", { name: "Create invite link" }).click();
    const linkInput = ana.page.getByLabel("Invite link");
    await expect(linkInput).toHaveValue(/\/join\/[A-Za-z0-9_-]{24}$/);
    await expect(ana.page.getByText("Expires in 24 hours")).toBeVisible();
    return new URL(await linkInput.inputValue()).pathname;
  }

  test("a new person signs up from the link and lands back on it after onboarding", async ({ browser }) => {
    const joinPath = await createLink(browser);
    const page = await (await browser.newContext()).newPage();

    await page.goto(joinPath);
    await expect(page.getByRole("heading", { name: "You've been invited to a group on LockdIn" })).toBeVisible();
    await expect(page.getByText("Exam Prep")).toHaveCount(0);

    await page.getByRole("link", { name: "Sign up" }).click();
    const username = `newbie_${Date.now().toString(36)}`;
    await page.getByLabel("Email").fill(`${username}@test.dev`);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await completeOnboarding(page, username, "Newbie");

    await expect(page).toHaveURL(new RegExp(`${joinPath}$`));
    await page.getByRole("button", { name: "Join group" }).click();
    await expect(page.getByRole("heading", { name: "Exam Prep" })).toBeVisible();
  });

  test("an existing user logs in from the link and lands back on it", async ({ browser }) => {
    const joinPath = await createLink(browser);
    const ben = await createUser(browser, "ben", "Ben");
    await signOut(ben.page);

    await ben.page.goto(joinPath);
    await ben.page.getByRole("link", { name: "Log in" }).click();
    await logIn(ben.page, ben.email);

    await expect(ben.page).toHaveURL(new RegExp(`${joinPath}$`));
    await expect(ben.page.getByRole("heading", { name: "Join Exam Prep?" })).toBeVisible();
  });
});
