import { expect, test } from "@playwright/test";
import {
  backdateRunningSession,
  closeSessionComplete,
  createGroup,
  createUser,
  inviteAndAccept,
  requireLocalSupabase,
  startSession,
  timer,
} from "./helpers";

requireLocalSupabase();

test.describe("weekly recap", () => {
  test("shows the week's time, goals, each group's top person and the streak, card by card", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Recap Crew");
    await inviteAndAccept(ana, ben, groupPath);

    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Biology");
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await ana.page.getByRole("checkbox", { name: "Recap Crew" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);
    await startSession(ana.page, "Biology");
    await backdateRunningSession(ana.email, 10);
    await timer(ana.page).getByRole("button", { name: "End session" }).click();
    await closeSessionComplete(ana.page);

    await ana.page.goto("/recap?week=0");
    await expect(ana.page.getByRole("heading", { name: "Your week so far" })).toBeVisible();
    await expect(ana.page.getByTestId("recap-total")).toHaveText("10m");
    await expect(ana.page.getByText("Nothing logged the week before.")).toBeVisible();

    const next = ana.page.getByRole("button", { name: "Next" });
    await expect(ana.page.getByRole("button", { name: "Previous" })).toBeDisabled();
    await next.click();
    const goals = ana.page.getByRole("region", { name: "Card 2 of 5" });
    await expect(goals.getByText("Biology")).toBeInViewport();
    await expect(goals.getByText("10m")).toBeVisible();
    await next.click();
    const groups = ana.page.getByRole("region", { name: "Card 3 of 5" });
    await expect(groups.getByText("Recap Crew")).toBeInViewport();
    await expect(groups.getByText("You were first")).toBeVisible();
    await next.click();
    await expect(ana.page.getByRole("region", { name: "Card 4 of 5" }).getByText("1 day")).toBeInViewport();
    await next.click();
    await expect(next).toBeDisabled();
    await ana.page.getByRole("link", { name: "Back to Home" }).click();
    await expect(ana.page).toHaveURL(/\/dashboard$/);

    // Ben logged nothing: Ana tops the group, and he has no rank.
    await ben.page.goto("/recap?week=0");
    await expect(ben.page.getByTestId("recap-total")).toHaveText("0m");
    await expect(ben.page.getByText("No time logged on any goal this week.")).toBeAttached();
    const top = ben.page.getByRole("region", { name: "Card 3 of 5" });
    await expect(top.getByText("Ana", { exact: true })).toBeAttached();
    await expect(top.getByText(/You were #/)).toHaveCount(0);

    // Last week is the default.
    await ben.page.goto("/recap");
    await expect(ben.page.getByRole("heading", { name: "Your week in review" })).toBeVisible();
  });
});
