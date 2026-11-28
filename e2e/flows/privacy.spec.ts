import { expect, test } from "@playwright/test";
import {
  backdateRunningSession,
  createGroup,
  createUser,
  endSession,
  inviteAndAccept,
  requireLocalSupabase,
  startSession,
} from "./helpers";

requireLocalSupabase();

// PRD 12.5: a user who is not connected to someone cannot see their goals or sessions.
// The database rules behind this are tested in supabase/tests/privacy.test.sql.

const NOT_FOUND = "This page could not be found";

test.describe("privacy", () => {
  test("someone outside a group can't open it, its members' goals, or their time", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const cleo = await createUser(browser, "cleo", "Cleo");
    const groupPath = await createGroup(ana, "Study Hall");
    await inviteAndAccept(ana, ben, groupPath);

    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Security+");
    await ana.page.getByRole("checkbox", { name: "Study Hall" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);
    await ana.page.getByRole("link", { name: /Security\+/ }).click();
    await expect(ana.page).toHaveURL(/\/goals\/[0-9a-f-]{36}$/);
    const goalPath = new URL(ana.page.url()).pathname;

    await startSession(ana.page, "Security+");
    await backdateRunningSession(ana.email, 45);
    await endSession(ana.page);

    // A stranger gets the same "not found" as a page that doesn't exist.
    await cleo.page.goto(groupPath);
    await expect(cleo.page.getByText(NOT_FOUND)).toBeVisible();
    await expect(cleo.page.getByText("Security+")).toHaveCount(0);
    await cleo.page.goto(goalPath);
    await expect(cleo.page.getByText(NOT_FOUND)).toBeVisible();

    // A group mate sees the shared goal and its time, but can't open it as an editor.
    await ben.page.goto(groupPath);
    await expect(ben.page.getByRole("region", { name: "Members' goals" }).getByText("Security+")).toBeVisible();
    await expect(
      ben.page.getByRole("region", { name: "Leaderboard" }).getByRole("listitem").filter({ hasText: "Ana" }),
    ).toContainText("#1");
    await ben.page.goto(goalPath);
    await expect(ben.page.getByText(NOT_FOUND)).toBeVisible();
  });

  test("leaving a group ends access both ways, even for the person who created it", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Run Club");
    await inviteAndAccept(ana, ben, groupPath);

    await ana.page.goto(groupPath);
    await ana.page.getByRole("button", { name: "Leave group" }).click();
    await ana.page.getByRole("button", { name: "Leave (Ben becomes admin)" }).click();
    await expect(ana.page).toHaveURL(/\/groups$/);

    // Ana created Run Club, but after leaving she can't open it.
    await ana.page.goto(groupPath);
    await expect(ana.page.getByText(NOT_FOUND)).toBeVisible();

    // And Ben no longer sees Ana anywhere in it.
    await ben.page.goto(groupPath);
    await expect(ben.page.getByRole("heading", { name: "Run Club" })).toBeVisible();
    await expect(ben.page.getByRole("region", { name: "Members" }).getByText("Ana")).toHaveCount(0);
    await expect(ben.page.getByRole("region", { name: "Leaderboard" }).getByText("Ana")).toHaveCount(0);
  });
});
