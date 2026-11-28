import { expect, test } from "@playwright/test";
import { createGroup, createUser, requireLocalSupabase } from "./helpers";

requireLocalSupabase();

test.describe("groups", () => {
  test("new groups default to the creator's timezone and make them admin", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await ana.page.goto("/groups/new");

    await expect(ana.page.getByLabel("Timezone")).toHaveValue("America/Chicago");
    await ana.page.getByLabel("Group name").fill("Cert Crew");
    await ana.page.getByRole("button", { name: "Create group" }).click();

    await expect(ana.page.getByText("1/25 members · Weeks reset Monday at midnight, Central Time")).toBeVisible();
    await expect(ana.page.getByText(`@${ana.username} · Admin`)).toBeVisible();
  });

  test("an admin invites by username and the invitee accepts", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Gym Squad");

    await ana.page.getByLabel("Invite by username").fill(`@${ben.username}`);
    await ana.page.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(ana.page.getByRole("status").filter({ hasText: "Invite sent" })).toBeVisible();
    await expect(ana.page.getByText("Waiting to accept")).toBeVisible();

    // Before accepting, Ben cannot open the group.
    await ben.page.goto(groupPath);
    await expect(ben.page.getByText("This page could not be found")).toBeVisible();

    await ben.page.goto("/groups");
    await expect(ben.page.getByText("Ana invited you to Gym Squad")).toBeVisible();
    await ben.page.getByRole("button", { name: "Accept" }).click();

    await expect(ben.page).toHaveURL(new RegExp(`${groupPath}$`));
    await expect(ben.page.getByText(`@${ana.username} · Admin`)).toBeVisible();

    await ana.page.reload();
    await expect(ana.page.getByText(`@${ben.username}`, { exact: true })).toBeVisible();
    await expect(ana.page.getByText("Waiting to accept")).toHaveCount(0);
  });

  test("an admin can edit the group but not its timezone; regular members cannot edit", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Draft Name");

    await ana.page.getByRole("button", { name: "Edit group" }).click();
    await ana.page.getByLabel("Group name").fill("Final Name");
    await ana.page.getByLabel(/Description/).fill("Half marathon in April");
    // The timezone is fixed once the group exists, so the form only shows it.
    await expect(ana.page.getByRole("combobox", { name: "Timezone" })).toHaveCount(0);
    await expect(ana.page.getByText("It can't be changed.", { exact: false })).toBeVisible();
    await ana.page.getByRole("button", { name: "Save changes" }).click();

    await expect(ana.page.getByRole("status").filter({ hasText: "Group updated." })).toBeVisible();
    await expect(ana.page.getByRole("heading", { name: "Final Name" })).toBeVisible();
    await expect(ana.page.getByText("Half marathon in April")).toBeVisible();
    await expect(ana.page.getByText("Weeks reset Monday at midnight, Central Time")).toBeVisible();

    await ana.page.getByLabel("Invite by username").fill(ben.username);
    await ana.page.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(ana.page.getByRole("status").filter({ hasText: "Invite sent" })).toBeVisible();
    await ben.page.goto("/groups");
    await ben.page.getByRole("button", { name: "Accept" }).click();
    await expect(ben.page).toHaveURL(new RegExp(`${groupPath}$`));
    await expect(ben.page.getByRole("button", { name: "Edit group" })).toHaveCount(0);
  });

  test("an admin sees a clear error for an invalid edit", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGroup(ana, "Keep Me");

    await ana.page.getByRole("button", { name: "Edit group" }).click();
    await ana.page.getByLabel("Group name").fill("   ");
    await ana.page.getByRole("button", { name: "Save changes" }).click();

    await expect(ana.page.getByText("Enter a group name.")).toBeVisible();
    await expect(ana.page.getByRole("heading", { name: "Keep Me" })).toBeVisible();
  });

  test("inviting a username that does not exist shows a clear error", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    await createGroup(ana, "Solo");

    await ana.page.getByLabel("Invite by username").fill("no_such_user_xyz");
    await ana.page.getByRole("button", { name: "Invite", exact: true }).click();

    await expect(ana.page.getByText("No one has that username. Check the spelling.")).toBeVisible();
  });

  test("someone with the invite link can join; a replaced link stops working", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const cleo = await createUser(browser, "cleo", "Cleo");
    const dev = await createUser(browser, "dev", "Dev");
    const groupPath = await createGroup(ana, "Run Club");

    await ana.page.getByRole("button", { name: "Create invite link" }).click();
    const linkInput = ana.page.getByLabel("Invite link");
    await expect(linkInput).toHaveValue(/\/join\/[A-Za-z0-9_-]{24}$/);
    const joinPath = new URL(await linkInput.inputValue()).pathname;

    await cleo.page.goto(joinPath);
    await expect(cleo.page.getByRole("heading", { name: "Join Run Club?" })).toBeVisible();
    await cleo.page.getByRole("button", { name: "Join group" }).click();
    await expect(cleo.page).toHaveURL(new RegExp(`${groupPath}$`));

    await ana.page.getByRole("button", { name: "Replace link" }).click();
    // The first click only asks for confirmation; the link must not change yet.
    await expect(linkInput).toHaveValue(new RegExp(`${joinPath}$`));
    await ana.page.getByRole("button", { name: "Replace (old link stops working)" }).click();
    await expect(linkInput).not.toHaveValue(new RegExp(`${joinPath}$`));

    await dev.page.goto(joinPath);
    await expect(dev.page.getByRole("heading", { name: "This invite link doesn't work" })).toBeVisible();
  });

  test("when the only admin leaves, the earliest member becomes admin with a notice", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const cleo = await createUser(browser, "cleo", "Cleo");
    const groupPath = await createGroup(ana, "Book Club");

    for (const invitee of [ben, cleo]) {
      await ana.page.getByLabel("Invite by username").fill(invitee.username);
      await ana.page.getByRole("button", { name: "Invite", exact: true }).click();
      // Match this invitee's message; the previous invite's message may still be showing.
      await expect(ana.page.getByRole("status").filter({ hasText: `Invite sent to @${invitee.username}.` })).toBeVisible();
      await invitee.page.goto("/groups");
      await invitee.page.getByRole("button", { name: "Accept" }).click();
      await expect(invitee.page).toHaveURL(new RegExp(`${groupPath}$`));
    }

    await ana.page.reload();
    await ana.page.getByRole("button", { name: "Leave group" }).click();
    // The first click only asks for confirmation; Ana is still on the group page.
    await expect(ana.page).toHaveURL(new RegExp(`${groupPath}$`));
    await ana.page.getByRole("button", { name: "Leave (Ben becomes admin)" }).click();
    await expect(ana.page).toHaveURL(/\/groups$/);

    await ben.page.goto("/groups");
    await expect(ben.page.getByText("New: you are admin")).toBeVisible();
    await ben.page.goto(groupPath);
    await expect(ben.page.getByText("You're now an admin of this group.")).toBeVisible();
    await expect(ben.page.getByText("Ana left the group")).toBeVisible();
    await ben.page.getByRole("button", { name: "Got it" }).click();
    await expect(ben.page.getByText("You're now an admin of this group.")).toHaveCount(0);

    await cleo.page.goto(groupPath);
    await expect(cleo.page.getByText(`@${ben.username} · Admin`)).toBeVisible();
  });
});
