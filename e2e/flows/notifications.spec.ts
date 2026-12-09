import { expect, test } from "@playwright/test";
import {
  backdateRunningSession,
  closeSessionComplete,
  createGroup,
  createUser,
  inviteAndAccept,
  requireLocalSupabase,
  sessionCompleteSheet,
  startSession,
  timer,
} from "./helpers";

requireLocalSupabase();

test.describe("notification settings", () => {
  test("choose kinds and quiet hours, mute someone's alerts, and land on the join banner", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Alert Crew");
    await inviteAndAccept(ana, ben, groupPath);

    // Settings: defaults, then save changes.
    await ben.page.goto("/settings");
    const cheers = ben.page.getByLabel("When someone cheers your session");
    await expect(cheers).toBeChecked();
    await expect(ben.page.getByLabel("Quiet hours start")).toHaveValue("22");
    await cheers.uncheck();
    await ben.page.getByLabel("Quiet hours end").selectOption("7");
    await ben.page.getByRole("button", { name: "Save notifications" }).click();
    await expect(ben.page.getByRole("status").filter({ hasText: "Notification settings saved." })).toBeVisible();
    await ben.page.reload();
    await expect(ben.page.getByLabel("When someone cheers your session")).not.toBeChecked();
    await expect(ben.page.getByLabel("Quiet hours end")).toHaveValue("7");

    // Mute Ana's Locked In alerts from one of her sessions; it shows in Settings.
    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Biology");
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await ana.page.getByRole("checkbox", { name: "Alert Crew" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);
    await startSession(ana.page, "Biology");
    await backdateRunningSession(ana.email, 10);
    await timer(ana.page).getByRole("button", { name: "End session" }).click();
    const sessionPath = await sessionCompleteSheet(ana.page)
      .getByRole("link", { name: "Session details" })
      .getAttribute("href");
    await closeSessionComplete(ana.page);

    await ben.page.goto(sessionPath!);
    await ben.page.getByRole("button", { name: "Mute Locked In alerts from Ana" }).click();
    await expect(ben.page.getByRole("button", { name: "Turn on Locked In alerts from Ana" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await ben.page.goto("/settings");
    await expect(ben.page.getByRole("heading", { name: "Muted Locked In alerts" })).toBeVisible();
    await ben.page.getByRole("button", { name: "Unmute" }).click();
    await expect(ben.page.getByRole("heading", { name: "Muted Locked In alerts" })).toHaveCount(0);

    // Tapping a "Ana is Locked In" notification lands on Home with a nudge.
    await ben.page.goto(`/dashboard?join=${ana.username}`);
    await expect(ben.page.getByText("Ana is Locked In.")).toBeVisible();
    await ben.page.goto("/dashboard?join=nobody_here_xyz");
    await expect(ben.page.getByText(/is Locked In\. Pick a goal/)).toHaveCount(0);
  });
});
