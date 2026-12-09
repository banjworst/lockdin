import { expect, test } from "@playwright/test";
import { backdateRunningSession, createUser, requireLocalSupabase, sessionCompleteSheet, startSession, timer } from "./helpers";

requireLocalSupabase();

test.describe("notifications pre-prompt", () => {
  test("asks after a finished session, and not again once answered", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const { page } = ana;
    // Headless Chromium answers "denied" for every site; act as a browser that hasn't asked yet.
    await page.addInitScript(() => {
      Object.defineProperty(Notification, "permission", { get: () => "default" });
    });

    await page.goto("/goals/new");
    await page.getByLabel("Goal", { exact: true }).fill("Guitar");
    await page.getByRole("button", { name: "Create goal" }).click();
    await expect(page).toHaveURL(/\/goals$/);

    for (const attempt of [1, 2]) {
      await startSession(page, "Guitar");
      await backdateRunningSession(ana.email, 5);
      await timer(page).getByRole("button", { name: "End session" }).click();
      const sheet = sessionCompleteSheet(page);
      await expect(sheet).toBeVisible();
      const prompt = sheet.getByText("Know when friends are Locked In");
      if (attempt === 1) {
        await expect(prompt).toBeVisible();
        await sheet.getByRole("button", { name: "Not now" }).click();
        await expect(prompt).toBeHidden();
      } else {
        await expect(prompt).toBeHidden();
      }
      await sheet.getByRole("button", { name: "Done" }).click();
    }
  });
});
