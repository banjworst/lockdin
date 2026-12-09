import { expect, test } from "@playwright/test";
import { createUser, requireLocalSupabase } from "./helpers";

requireLocalSupabase();

// The phone tab bar: Home · Groups · Lock In · Activity · You.
test.describe("phone navigation", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the Lock In button readies a session, and You and Groups reach every page", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const { page } = ana;
    await page.setViewportSize({ width: 390, height: 844 });
    const tabs = page.getByRole("navigation", { name: "Main" });
    const lockIn = tabs.getByRole("button", { name: "Lock In" });

    // No goals yet: Lock In goes to making one.
    await lockIn.click();
    await expect(page).toHaveURL(/\/goals\/new$/);
    await page.getByLabel("Goal", { exact: true }).fill("Piano");
    await page.getByRole("button", { name: "Create goal" }).click();
    await expect(page).toHaveURL(/\/goals$/);

    // With a goal: Lock In puts you on the goal picker, one tap from Start.
    await tabs.getByRole("link", { name: "Activity" }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await lockIn.click();
    await expect(page.getByLabel("Goal for this session")).toBeFocused();
    await page.getByRole("button", { name: "Start" }).click();
    const screen = page.getByRole("dialog", { name: /Locked In/ });
    await expect(screen).toBeVisible();
    await screen.getByRole("button", { name: "Minimize" }).click();
    await expect(screen).toBeHidden();

    // While a session runs, Lock In reopens the full-screen timer.
    await expect(page.getByRole("button", { name: "End session" })).toBeVisible();
    await lockIn.click();
    await expect(screen).toBeVisible();
    await screen.getByRole("button", { name: "Minimize" }).click();

    // You: goals, history, recap, friends and settings.
    await tabs.getByRole("link", { name: "You" }).click();
    await expect(page.getByRole("heading", { name: "Ana" })).toBeVisible();
    await page.getByRole("link", { name: /^Settings/ }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(tabs.getByRole("link", { name: "You" })).toHaveAttribute("aria-current", "page");

    // Groups and Friends share a tab, with a switch between them.
    await tabs.getByRole("link", { name: "Groups" }).click();
    const switcher = page.getByRole("navigation", { name: "Groups and friends" });
    await switcher.getByRole("link", { name: "Friends" }).click();
    await expect(page).toHaveURL(/\/friends$/);
    await expect(tabs.getByRole("link", { name: "Groups" })).toHaveAttribute("aria-current", "page");
  });
});
