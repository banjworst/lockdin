import { expect, test } from "@playwright/test";
import { backdateRunningSession, createUser, endSession, requireLocalSupabase, startSession } from "./helpers";

requireLocalSupabase();

test.describe("streaks and weekly target", () => {
  test("a weekly target shows as a ring on Home, and logging time starts a streak", async ({ browser }) => {
    const user = await createUser(browser, "streak", "Streak");
    const { page } = user;

    await page.goto("/dashboard");
    await expect(page.getByTestId("streak")).toHaveText("Log time today to start a streak");
    await expect(page.getByRole("progressbar", { name: "Weekly target" })).toHaveCount(0);
    await page.getByRole("link", { name: "Set a weekly target" }).click();
    await expect(page).toHaveURL(/\/settings$/);

    const target = page.getByLabel("Hours per week (optional)");
    await target.fill("2");
    await page.getByRole("button", { name: "Save target" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Weekly target saved." })).toBeVisible();

    await page.goto("/goals/new");
    await page.getByLabel("Goal", { exact: true }).fill("Guitar");
    await page.getByRole("button", { name: "Create goal" }).click();
    await expect(page).toHaveURL(/\/goals$/);

    await page.goto("/dashboard");
    const ring = page.getByRole("progressbar", { name: "Weekly target" });
    await expect(ring).toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByText("2h to go of 2h")).toBeVisible();

    await startSession(page, "Guitar");
    await backdateRunningSession(user.email, 70);
    await endSession(page);

    await page.goto("/dashboard");
    await expect(page.getByTestId("streak")).toContainText("1-day streak");
    await expect(page.getByTestId("streak")).toContainText("Today is done");
    await expect(ring).not.toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByText(/to go of 2h$/)).toBeVisible();

    // Clearing the target removes the ring.
    await page.goto("/settings");
    await page.getByLabel("Hours per week (optional)").fill("");
    await page.getByRole("button", { name: "Save target" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Weekly target removed." })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "Set a weekly target" })).toBeVisible();
    await expect(ring).toHaveCount(0);
  });
});
