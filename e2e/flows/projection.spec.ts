import { expect, test } from "@playwright/test";
import { backdateRunningSession, createUser, endSession, requireLocalSupabase, startSession } from "./helpers";

requireLocalSupabase();

test.describe("projected finish date", () => {
  test("appears once there is enough time to project from, and compares with the deadline", async ({ browser }) => {
    const solo = await createUser(browser, "pace", "Pace");
    await solo.page.goto("/goals/new");
    await solo.page.getByLabel("Goal", { exact: true }).fill("Half Marathon");
    await solo.page.getByLabel("Target hours (optional)").fill("10");
    await solo.page.getByLabel("Deadline (optional)").fill("2030-01-01");
    await solo.page.getByRole("button", { name: "Create goal" }).click();
    await expect(solo.page).toHaveURL(/\/goals$/);

    const card = solo.page.getByRole("listitem").filter({ hasText: "Half Marathon" });
    await expect(card.getByTestId("projected-finish")).toHaveText("Log a bit more time to see when you'll finish.");

    await startSession(solo.page, "Half Marathon");
    await backdateRunningSession(solo.email, 70);
    await endSession(solo.page);

    // 70 minutes over a new goal's 7-day window is 10 minutes a day: about 53 days to go.
    await solo.page.goto("/dashboard");
    const projection = solo.page
      .getByRole("listitem")
      .filter({ hasText: "Half Marathon" })
      .getByTestId("projected-finish");
    await expect(projection).toContainText(/^If you keep going at this rate, you will finish by \w{3} \d{1,2}, \d{4}\./);
    await expect(projection).toContainText(/That's \d+ days before the deadline\./);
  });
});
