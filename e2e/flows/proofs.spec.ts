import { expect, test, type Page } from "@playwright/test";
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

/** A small real PNG, drawn by the browser so it always decodes. */
async function testPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#10b981";
    context.fillRect(0, 0, 40, 30);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

test.describe("proof-of-work photos", () => {
  test("attached from the session-complete sheet, seen by the group, removable by the owner", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const ben = await createUser(browser, "ben", "Ben");
    const groupPath = await createGroup(ana, "Proof Crew");
    await inviteAndAccept(ana, ben, groupPath);

    await ana.page.goto("/goals/new");
    await ana.page.getByLabel("Goal", { exact: true }).fill("Security+");
    await ana.page.getByRole("radio", { name: /^Groups/ }).check();
    await ana.page.getByRole("checkbox", { name: "Proof Crew" }).check();
    await ana.page.getByRole("button", { name: "Create goal" }).click();
    await expect(ana.page).toHaveURL(/\/goals$/);

    await startSession(ana.page, "Security+");
    await backdateRunningSession(ana.email, 30);
    await timer(ana.page).getByRole("button", { name: "End session" }).click();

    const sheet = sessionCompleteSheet(ana.page);
    await expect(sheet.getByText("+30m")).toBeVisible();
    await sheet.locator('input[type="file"]').setInputFiles({
      name: "desk.png",
      mimeType: "image/png",
      buffer: await testPng(ana.page),
    });
    await expect(sheet.getByRole("img", { name: "Proof-of-work photo" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Replace photo" })).toBeVisible();
    const sessionPath = await sheet.getByRole("link", { name: "Session details" }).getAttribute("href");
    expect(sessionPath).toMatch(/^\/sessions\/[0-9a-f-]{36}$/);
    await closeSessionComplete(ana.page);

    // Ben, in the group, sees it on the session page.
    await ben.page.goto(sessionPath!);
    const photo = ben.page.getByRole("img", { name: "Proof-of-work photo from Ana" });
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(ben.page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);

    // Ana removes it; Ben no longer sees it.
    await ana.page.goto(sessionPath!);
    await expect(ana.page.getByRole("img", { name: "Proof-of-work photo" })).toBeVisible();
    await ana.page.getByRole("button", { name: "Remove photo" }).click();
    await expect(ana.page.getByRole("button", { name: "Add proof photo" })).toBeVisible();
    await ben.page.reload();
    await expect(ben.page.getByRole("heading", { name: /Security\+/ })).toBeVisible();
    await expect(photo).toHaveCount(0);
  });
});
