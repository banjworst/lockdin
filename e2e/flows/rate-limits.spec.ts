import { expect, test } from "@playwright/test";
import { createGroup, createUser, requireLocalSupabase, timer, useUpRateLimit } from "./helpers";

requireLocalSupabase();

// Each test fills a count up to its limit directly, then does the action once in the UI.

test.describe("rate limits", () => {
  test("the timer refuses a 31st change in a minute and says to wait", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Piano");
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);

    await useUpRateLimit(ana.email, "timer", 30);
    await timer(ana.page).getByRole("button", { name: "Start" }).click();

    await expect(ana.page.getByText("Too many timer changes in a minute. Wait a moment and try again.")).toBeVisible();
    await expect(timer(ana.page).getByText("Off the Clock")).toBeVisible();
  });

  test("friend requests stop after 30 in an hour, and unknown usernames count", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const fay = await createUser(browser, "fay", "Fay");
    await ana.page.goto("/friends");
    const usernameField = ana.page.getByLabel("Add a friend by username");
    const send = ana.page.getByRole("button", { name: "Send request" });

    // An unknown username still gets the usual message.
    await usernameField.fill("nobody_here_123");
    await send.click();
    await expect(ana.page.getByText("No one has that username. Check the spelling.")).toBeVisible();

    await useUpRateLimit(ana.email, "friend_request", 30);
    await usernameField.fill(`@${fay.username}`);
    await send.click();

    await expect(ana.page.getByText("You've done that too many times this hour. Try again later.")).toBeVisible();
    await fay.page.goto("/friends");
    await expect(fay.page.getByText("Ana")).toHaveCount(0);
  });

  test("invites stop after 30 in an hour", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Limit Crew");

    await useUpRateLimit(ana.email, "invite", 30);
    await ana.page.goto(groupPath);
    await ana.page.getByLabel("Invite by username").fill(ben.username);
    await ana.page.getByRole("button", { name: "Invite", exact: true }).click();

    await expect(ana.page.getByText("You've done that too many times this hour. Try again later.")).toBeVisible();
    await ben.page.goto("/groups");
    await expect(ben.page.getByRole("button", { name: "Accept" })).toHaveCount(0);
  });
});
