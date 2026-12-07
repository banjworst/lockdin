import { expect, test, type Page } from "@playwright/test";
import {
  avatarFileCount,
  createGroup,
  createUser,
  inviteAndAccept,
  localAccountExists,
  localUserId,
  recoveryLinkPath,
  requireLocalSupabase,
  signOut,
  TEST_PASSWORD,
} from "./helpers";

requireLocalSupabase();

const NEW_PASSWORD = "N3w-pass!word";
// A 4×2 PNG: tiny, but a real image the browser can decode and crop.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAE0lEQVR4nGP4z8AARGDiPwMyBwBnsgf5Q2OaZwAAAABJRU5ErkJggg==",
  "base64",
);

async function logInWith(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test.describe("settings", () => {
  test("change display name and timezone", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const page = ana.page;
    await page.goto("/settings");

    const profile = page.getByRole("region", { name: "Profile", exact: true });
    await profile.getByLabel("Display name").fill("Ana Lopez");
    await expect(profile.getByLabel("Timezone")).toBeEnabled();
    await profile.getByLabel("Timezone").selectOption("Asia/Tokyo");
    await profile.getByRole("button", { name: "Save profile" }).click();
    await expect(profile.getByRole("status")).toHaveText("Profile saved.");

    await page.reload();
    await expect(page.getByText(/^Ana Lopez · @/)).toBeVisible();
    await expect(profile.getByLabel("Timezone")).toHaveValue("Asia/Tokyo");
    await page.goto("/dashboard");
    await expect(page.getByText(/Japan|Tokyo/).first()).toBeVisible();
  });

  test("change password: needs the current one, then the new one works", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const page = ana.page;
    await page.goto("/settings");
    const security = page.getByRole("region", { name: "Security" });

    await security.getByLabel("Current password").fill("Wrong-pass1!");
    await security.getByLabel("New password").fill(NEW_PASSWORD);
    await security.getByRole("button", { name: "Change password" }).click();
    await expect(security.getByText("That isn't your current password.")).toBeVisible();

    await security.getByLabel("Current password").fill(TEST_PASSWORD);
    await security.getByLabel("New password").fill(NEW_PASSWORD);
    await security.getByRole("button", { name: "Change password" }).click();
    await expect(security.getByRole("status")).toHaveText("Password changed.");

    await signOut(page);
    await logInWith(page, ana.email, TEST_PASSWORD);
    await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
    await logInWith(page, ana.email, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("forgot password: the email link lets you choose a new one", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await signOut(ana.page);

    const page = ana.page;
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel("Email").fill(ana.email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    // The same answer for any email, so nobody can check who has an account.
    await expect(page.getByRole("status")).toHaveText(
      "If an account uses that email, we've sent it a link to reset your password.",
    );

    await page.goto(await recoveryLinkPath(ana.email));
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await signOut(page);
    await logInWith(page, ana.email, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("delete account: type-to-confirm, then everything is gone and the group carries on", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Crew");
    await inviteAndAccept(ana, ben, groupPath);
    const anaId = await localUserId(ana.email);

    const page = ana.page;
    await page.goto("/settings");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Upload photo" }).click();
    await (await chooser).setFiles({ name: "me.png", mimeType: "image/png", buffer: TINY_PNG });
    await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
    expect(await avatarFileCount(anaId)).toBe(1);

    const danger = page.getByRole("region", { name: "Danger zone" });
    await danger.getByRole("button", { name: "Delete account…" }).click();
    const confirm = danger.getByRole("button", { name: "Delete my account" });
    await expect(confirm).toBeDisabled();
    await danger.getByLabel(`Type ${ana.username} to confirm`).fill("not-me");
    await expect(confirm).toBeDisabled();
    await danger.getByLabel(`Type ${ana.username} to confirm`).fill(ana.username);
    await confirm.click();

    await expect(page).toHaveURL(/\/login\?notice=account_deleted$/);
    await expect(page.getByRole("status")).toHaveText("Your account and all of its data have been deleted.");
    expect(await localAccountExists(ana.email)).toBe(false);
    expect(await avatarFileCount(anaId)).toBe(0);

    // Ben's group keeps going, with Ben as its admin.
    await ben.page.goto(groupPath);
    const members = ben.page.getByRole("region", { name: "Members", exact: true });
    await expect(members.getByText("Ana")).toHaveCount(0);
    await expect(members.getByRole("listitem").filter({ hasText: "Ben" })).toContainText("Admin");
  });

  test("notifications start off, set nothing up until turned on, and turn on and off", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const page = ana.page;
    // Headless browsers have no notification prompt or push service, so stand in for just
    // those two: the permission (as if the person said yes, and recording when it was asked)
    // and the push service's subscription. Registering the service worker, saving the
    // subscription, and reading it back through row-level security are all real.
    const endpoint = `https://push.example/e2e-${ana.username}`;
    await page.addInitScript((fakeEndpoint) => {
      const state = { permission: "default", asked: 0, subscribed: false };
      (window as unknown as { pushTest: typeof state }).pushTest = state;
      Object.defineProperty(Notification, "permission", { get: () => state.permission });
      Notification.requestPermission = async () => {
        state.asked += 1;
        state.permission = "granted";
        return "granted";
      };
      const fake = {
        endpoint: fakeEndpoint,
        toJSON: () => ({ endpoint: fakeEndpoint, keys: { p256dh: "BTestKey", auth: "test-auth" } }),
        unsubscribe: async () => {
          state.subscribed = false;
          localStorage.removeItem("pushTestSubscribed");
          return true;
        },
      };
      state.subscribed = localStorage.getItem("pushTestSubscribed") === "1";
      if (state.subscribed) {
        state.permission = "granted";
      }
      PushManager.prototype.getSubscription = async () => (state.subscribed ? (fake as unknown as PushSubscription) : null);
      PushManager.prototype.subscribe = async () => {
        state.subscribed = true;
        localStorage.setItem("pushTestSubscribed", "1");
        return fake as unknown as PushSubscription;
      };
    }, endpoint);
    await page.goto("/settings");

    const toggle = page.getByRole("switch", { name: "Push notifications on this device" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    // Nothing is asked or registered until the person turns it on.
    expect(await page.evaluate(() => (window as unknown as { pushTest: { asked: number } }).pushTest.asked)).toBe(0);
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((list) => list.length))).toBe(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(await page.evaluate(() => (window as unknown as { pushTest: { asked: number } }).pushTest.asked)).toBe(1);
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((list) => list.length))).toBe(1);
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-checked", "true");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  });
});
