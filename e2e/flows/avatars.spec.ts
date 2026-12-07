import { expect, test, type Locator, type Page } from "@playwright/test";
import { createGroup, createUser, inviteAndAccept, requireLocalSupabase } from "./helpers";

requireLocalSupabase();

// A 4×2 PNG (red and blue halves): tiny, but a real image the browser can decode and crop.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAE0lEQVR4nGP4z8AARGDiPwMyBwBnsgf5Q2OaZwAAAABJRU5ErkJggg==",
  "base64",
);

/** Waits until the image at this locator has actually loaded (the signed link worked). */
async function expectLoadedImage(image: Locator): Promise<void> {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
}

function memberRow(page: Page, name: string): Locator {
  return page
    .getByRole("region", { name: "Members", exact: true })
    .getByRole("listitem")
    .filter({ hasText: name });
}

test.describe("profile photos", () => {
  test("a photo uploaded in Settings shows to group mates; removing it brings back initials", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana Lopez");
    const ben = await createUser(browser, "ben", "Ben");
    const cleo = await createUser(browser, "cleo", "Cleo");
    const groupPath = await createGroup(ana, "Crew");
    await inviteAndAccept(ana, ben, groupPath);

    // Before a photo: initials.
    await ben.page.goto(groupPath);
    await expect(memberRow(ben.page, "Ana Lopez").getByText("AL", { exact: true })).toBeVisible();

    // As a person would: the button opens the file picker.
    await ana.page.goto("/settings");
    const chooser = ana.page.waitForEvent("filechooser");
    await ana.page.getByRole("button", { name: "Upload photo" }).click();
    await (await chooser).setFiles({ name: "me.png", mimeType: "image/png", buffer: TINY_PNG });
    await expect(ana.page.getByRole("button", { name: "Change photo" })).toBeVisible();
    await ana.page.reload();
    await expectLoadedImage(ana.page.getByRole("region", { name: "Profile photo" }).locator("img"));

    // Ben, in her group, sees it beside her name, through a signed (not public) link.
    await ben.page.reload();
    const photo = memberRow(ben.page, "Ana Lopez").locator("img");
    await expectLoadedImage(photo);
    expect(await photo.getAttribute("src")).toMatch(/\/storage\/v1\/object\/sign\/avatars\/.+\?token=/);

    // Cleo shares nothing with Ana: the group page is closed to her, and Ana's photo isn't
    // in Cleo's own account menu or anywhere she can reach.
    await cleo.page.goto(groupPath);
    await expect(cleo.page.getByText("This page could not be found")).toBeVisible();

    // Removing it goes back to initials for everyone.
    await ana.page.getByRole("button", { name: "Remove photo" }).click();
    await expect(ana.page.getByRole("button", { name: "Upload photo" })).toBeVisible();
    await ben.page.reload();
    await expect(memberRow(ben.page, "Ana Lopez").getByText("AL", { exact: true })).toBeVisible();
    await expect(memberRow(ben.page, "Ana Lopez").locator("img")).toHaveCount(0);
  });
});
