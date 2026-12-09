import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  backdateRunningSession,
  createUser,
  lockedInScreen,
  requireLocalSupabase,
  timer,
  type TestUser,
} from "./helpers";

requireLocalSupabase();

async function createGoal(user: TestUser, title: string): Promise<void> {
  await user.page.goto("/goals/new");
  await user.page.getByLabel("Goal", { exact: true }).fill(title);
  await user.page.getByRole("button", { name: "Create goal" }).click();
  await expect(user.page).toHaveURL(/\/goals$/);
}

function openFullScreen(page: Page): Locator {
  return timer(page).getByRole("button", { name: /^Open full-screen timer/ });
}

async function backgroundColor(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor);
}

test.describe("full-screen Locked In view", () => {
  test("Start opens it; it minimizes to a green bar that reopens it, and ends the session", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGoal(ana, "Piano practice");
    const page = ana.page;
    const neutralBar = await backgroundColor(timer(page));

    await timer(page).getByRole("button", { name: "Start" }).click();
    const screen = lockedInScreen(page);
    await expect(screen).toBeVisible();
    await expect(screen.getByRole("heading", { name: "Piano practice" })).toBeVisible();
    await expect(screen.getByText("Locked In", { exact: true })).toBeVisible();
    await expect(screen.getByLabel(/^Time logged: 0:00:0\d$/)).toBeVisible();

    // The chevron minimizes; the bar is green while the session runs.
    await screen.getByRole("button", { name: "Minimize" }).click();
    await expect(screen).toBeHidden();
    await expect(timer(page).getByText("Locked In")).toBeVisible();
    const runningBar = await backgroundColor(timer(page));
    expect(runningBar).not.toBe(neutralBar);

    // The bar stays across pages, and tapping it reopens the full-screen view.
    await page.getByRole("link", { name: "Groups" }).click();
    await expect(page).toHaveURL(/\/groups$/);
    await openFullScreen(page).click();
    await expect(screen).toBeVisible();

    // The nav stays usable above it; going to another page minimizes it.
    await page.getByRole("link", { name: "Activity" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(screen).toBeHidden();
    await openFullScreen(page).click();
    await expect(screen).toBeVisible();

    // Escape minimizes too, and so does a tap anywhere on it.
    await page.keyboard.press("Escape");
    await expect(screen).toBeHidden();
    await openFullScreen(page).click();
    await screen.getByLabel(/^Time logged:/).click();
    await expect(screen).toBeHidden();

    // End session lives in the bar; the bar goes back to neutral.
    await timer(page).getByRole("button", { name: "End session" }).click();
    await expect(timer(page).getByRole("button", { name: "Start" })).toBeVisible();
    expect(await backgroundColor(timer(page))).toBe(neutralBar);
  });

  test("the 2-hour check-in shows above the full-screen view and above the bar", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGoal(ana, "Half Marathon");
    const page = ana.page;
    await timer(page).getByRole("button", { name: "Start" }).click();
    await lockedInScreen(page).getByRole("button", { name: "Minimize" }).click();
    // Start is shown at once; wait for the server's session before changing it.
    await expect(timer(page).getByRole("button", { name: "End session" })).toBeVisible();

    // Minimized: the check-in is on top of the page.
    await backdateRunningSession(ana.email, 125);
    await page.reload();
    const dialog = page.getByRole("alertdialog", { name: "Still Lockd In?" });
    await expect(dialog).toBeVisible();

    // Full screen: the check-in is still on top, and its buttons are reachable
    // (Playwright refuses to click a button covered by another element). The check-in
    // covers the bar, so open the full screen with a direct click event, as happens when
    // the pause arrives while it's already open.
    await openFullScreen(page).dispatchEvent("click");
    await expect(lockedInScreen(page)).toBeVisible();
    await expect(lockedInScreen(page).getByText("Paused")).toBeVisible();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Yes, still Lockd In" }).click();
    await expect(dialog).toBeHidden();
    await expect(lockedInScreen(page).getByText("Locked In", { exact: true })).toBeVisible();
  });

  test("vacation mode shows a sky-blue wash with palms and birds, still under reduced motion", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const page = ana.page;
    await timer(page).getByRole("button", { name: "Set vacation mode" }).click();
    await expect(timer(page).getByText("Vacation mode", { exact: true })).toBeVisible();
    await expect(timer(page).getByRole("button", { name: "End vacation mode" })).toBeVisible();

    const birds = page.locator(".animate-bird-drift");
    const palms = page.locator(".animate-palm-sway");
    await expect(birds).toHaveCount(3);
    await expect(palms).toHaveCount(2);
    expect(await palms.first().evaluate((node) => getComputedStyle(node).animationName)).toBe("palm-sway");

    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await palms.first().evaluate((node) => getComputedStyle(node).animationName)).toBe("none");
    expect(await birds.first().evaluate((node) => getComputedStyle(node).display)).toBe("none");

    await timer(page).getByRole("button", { name: "End vacation mode" }).click();
    await expect(timer(page).getByText("Off the Clock", { exact: true })).toBeVisible();
    await expect(birds).toHaveCount(0);
  });

  test("with reduced motion, the locks hold still", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGoal(ana, "Reading");
    const page = ana.page;
    await page.emulateMedia({ reducedMotion: "reduce" });

    await timer(page).getByRole("button", { name: "Start" }).click();
    const screen = lockedInScreen(page);
    await expect(screen).toBeVisible();
    const animations = await screen.evaluate((element) =>
      [element, ...element.querySelectorAll("*")].map((node) => getComputedStyle(node).animationName),
    );
    expect(animations.every((name) => name === "none")).toBe(true);

    // The sign-in screen's lock too.
    const visitor = await browser.newPage();
    await visitor.emulateMedia({ reducedMotion: "reduce" });
    await visitor.goto("/login");
    const shackle = visitor.locator("svg path").first();
    expect(await shackle.evaluate((node) => getComputedStyle(node).animationName)).toBe("none");
    await visitor.emulateMedia({ reducedMotion: "no-preference" });
    expect(await shackle.evaluate((node) => getComputedStyle(node).animationName)).not.toBe("none");
  });
});
