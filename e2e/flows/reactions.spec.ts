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

test.describe("cheers, reports and blocks", () => {
  test("a group mate cheers a session, reports and blocks, then unblocks", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Cheer Crew");
    await inviteAndAccept(ana, ben, groupPath);

    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Marathon");
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await ana.page.getByRole("checkbox", { name: "Cheer Crew" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);

    await startSession(ana.page, "Marathon");
    await backdateRunningSession(ana.email, 20);
    await timer(ana.page).getByRole("button", { name: "End session" }).click();
    const sessionPath = await sessionCompleteSheet(ana.page)
      .getByRole("link", { name: "Session details" })
      .getAttribute("href");
    await closeSessionComplete(ana.page);

    // Ana can't cheer herself; there's nothing to show yet.
    await ana.page.goto(sessionPath!);
    await expect(ana.page.getByRole("group", { name: "Cheer this session" })).toHaveCount(0);
    await expect(ana.page.getByText(/Report or block/)).toHaveCount(0);

    // Ben cheers.
    await ben.page.goto(sessionPath!);
    const cheers = ben.page.getByRole("group", { name: "Cheer this session" });
    await cheers.getByRole("button", { name: "Clap" }).click();
    await expect(cheers.getByRole("button", { name: "Clap, 1" })).toHaveAttribute("aria-pressed", "true");
    await cheers.getByRole("button", { name: "Fire" }).click();
    await expect(cheers.getByRole("button", { name: "Fire, 1" })).toHaveAttribute("aria-pressed", "true");

    await ana.page.reload();
    await expect(ana.page.getByTestId("reactions")).toContainText("Cheers from Ben");

    // Ben reports, then blocks Ana.
    await ben.page.reload();
    await ben.page.getByText("Report or block Ana").click();
    await ben.page.getByRole("button", { name: "Send report" }).click();
    await expect(ben.page.getByText("Choose a reason.")).toBeVisible();
    await ben.page.getByRole("radio", { name: "Spam or fake activity" }).check();
    await ben.page.getByRole("button", { name: "Send report" }).click();
    await expect(ben.page.getByRole("status").filter({ hasText: "Thanks. We'll review your report." })).toBeVisible();

    await ben.page.getByRole("button", { name: "Block Ana" }).click();
    await ben.page.getByRole("button", { name: "Yes, block Ana" }).click();
    await expect(ben.page.getByText("You blocked Ana. Undo this in Settings.")).toBeVisible();

    // Blocked: Ben can't cheer Ana's sessions.
    await ben.page.reload();
    await ben.page.getByRole("group", { name: "Cheer this session" }).getByRole("button", { name: /^Strong/ }).click();
    await expect(ben.page.getByRole("alert").filter({ hasText: "You can't react to this session." })).toBeVisible();

    // Unblock from Settings.
    await ben.page.goto("/settings");
    const blocked = ben.page.getByRole("region", { name: "Blocked people" });
    await expect(blocked.getByText("Ana")).toBeVisible();
    await blocked.getByRole("button", { name: "Unblock" }).click();
    await expect(blocked.getByText("You haven't blocked anyone.", { exact: false })).toBeVisible();
  });
});
