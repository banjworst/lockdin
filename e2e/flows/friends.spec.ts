import { expect, test, type Page } from "@playwright/test";
import {
  backdateRunningSession,
  createUser,
  endSession,
  requireLocalSupabase,
  startSession,
  type TestUser,
} from "./helpers";

requireLocalSupabase();

const NOT_FOUND = "This page could not be found";

async function createGoal(page: Page, title: string, visibility: "Friends" | "Private"): Promise<void> {
  await page.goto("/goals/new");
  await page.getByLabel("Goal", { exact: true }).fill(title);
  await page.getByRole("radio", { name: new RegExp(`^${visibility}`) }).check();
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page).toHaveURL(/\/goals$/);
}

async function logTime(user: TestUser, goalTitle: string, minutes: number): Promise<void> {
  await startSession(user.page, goalTitle);
  await backdateRunningSession(user.email, minutes);
  await endSession(user.page);
}

async function sendRequest(from: TestUser, to: TestUser): Promise<void> {
  await from.page.goto("/friends");
  await from.page.getByLabel("Add a friend by username").fill(`@${to.username}`);
  await from.page.getByRole("button", { name: "Send request" }).click();
  await expect(from.page.getByRole("status").filter({ hasText: `Request sent to @${to.username}.` })).toBeVisible();
}

test.describe("friends", () => {
  test("a friend sees your Friends goals and their sessions, never private ones", async ({ browser }) => {
    const ana = await createUser(browser, "ana", "Ana");
    const fay = await createUser(browser, "fay", "Fay");

    // With no groups, a Friends goal needs no group picked.
    await createGoal(ana.page, "Half Marathon", "Friends");
    await createGoal(ana.page, "Diary", "Private");
    await expect(
      ana.page.getByRole("listitem").filter({ hasText: "Half Marathon" }).getByText("Friends", { exact: true }).first(),
    ).toBeVisible();
    await logTime(ana, "Half Marathon", 45);
    await logTime(ana, "Diary", 20);

    // Ana's request shows as sent, by username only; asking twice is refused.
    await sendRequest(ana, fay);
    const sent = ana.page.getByRole("region", { name: "Sent" });
    await expect(sent.getByText(`@${fay.username}`)).toBeVisible();
    await expect(sent.getByText("Fay", { exact: true })).toHaveCount(0);
    await ana.page.getByLabel("Add a friend by username").fill(fay.username);
    await ana.page.getByRole("button", { name: "Send request" }).click();
    await expect(ana.page.getByText("You already sent them a request.")).toBeVisible();

    // Before accepting, Fay can't open Ana's page.
    const anaPath = `/friends/${ana.username}`;
    await fay.page.goto(anaPath);
    await expect(fay.page.getByText(NOT_FOUND)).toBeVisible();

    // Fay accepts.
    await fay.page.goto("/friends");
    const requests = fay.page.getByRole("region", { name: "Requests" });
    await expect(requests.getByText("Ana", { exact: true })).toBeVisible();
    await requests.getByRole("button", { name: "Accept" }).click();
    const friends = fay.page.getByRole("region", { name: "Your friends" });
    await expect(friends.getByText("Off the Clock")).toBeVisible();

    // Fay sees the Friends goal with its time and its session; the private goal is hidden.
    await friends.getByRole("link", { name: /Ana/ }).click();
    await expect(fay.page).toHaveURL(new RegExp(`${anaPath}$`));
    await expect(fay.page.getByRole("heading", { name: "Ana" })).toBeVisible();
    const goals = fay.page.getByRole("region", { name: "Goals" });
    await expect(goals.getByText("Half Marathon")).toBeVisible();
    await expect(goals.getByText(/^45m/)).toBeVisible();
    const sessions = fay.page.getByRole("region", { name: "Sessions" });
    await expect(sessions.getByRole("link", { name: /Half Marathon/ })).toHaveCount(1);
    await expect(fay.page.getByText("Diary")).toHaveCount(0);

    // Fay can open the session itself.
    await sessions.getByRole("link", { name: /Half Marathon/ }).click();
    await expect(fay.page).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/);
    await expect(fay.page.getByText("Half Marathon").first()).toBeVisible();

    // After unfriending, the page is gone for both.
    await fay.page.goto(anaPath);
    await fay.page.getByRole("button", { name: "Unfriend" }).click();
    await fay.page.getByRole("button", { name: "Unfriend Ana" }).click();
    await expect(fay.page.getByRole("heading", { name: "Ana" })).toHaveCount(0, { timeout: 10_000 });
    await fay.page.goto(anaPath);
    await expect(fay.page.getByText(NOT_FOUND)).toBeVisible();
  });

  test("asking someone who already asked you makes you friends", async ({ browser }) => {
    const gil = await createUser(browser, "gil", "Gil");
    const hal = await createUser(browser, "hal", "Hal");

    await sendRequest(gil, hal);
    await hal.page.goto("/friends");
    await hal.page.getByLabel("Add a friend by username").fill(gil.username);
    await hal.page.getByRole("button", { name: "Send request" }).click();
    await expect(hal.page.getByText(`You and @${gil.username} are now friends.`)).toBeVisible();

    await gil.page.goto("/friends");
    await expect(gil.page.getByRole("region", { name: "Your friends" }).getByText("Hal", { exact: true })).toBeVisible();
    await expect(gil.page.getByRole("region", { name: "Sent" })).toHaveCount(0);
  });
});
