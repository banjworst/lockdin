import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

/**
 * Call at the top of every flows spec. Skips the file unless it was started through
 * playwright.flows.config.ts, which verifies the target is local Supabase.
 */
export function requireLocalSupabase(): void {
  test.skip(
    !process.env.E2E_LOCAL_SUPABASE_URL,
    "Signed-in flows run only via `npm run test:e2e:flows` against local Supabase.",
  );
}

export const TEST_PASSWORD = "Lockd1n!pass";

export interface TestUser {
  page: Page;
  email: string;
  username: string;
  displayName: string;
}

let userCounter = 0;

/** A username unique across runs and parallel workers, within the 20-character limit. */
function uniqueUsername(label: string): string {
  userCounter += 1;
  const suffix = `${Date.now().toString(36)}${userCounter}${Math.floor(Math.random() * 1000)}`;
  return `${label.slice(0, 5)}_${suffix}`.slice(0, 20).toLowerCase();
}

/**
 * Contexts opened by createUser, by the test that opened them. Tests share a worker's
 * browser and never close their contexts, so without this every earlier test's pages
 * would keep running (live timers, realtime) and slow the rest of the run.
 */
const openContexts: { testId: string; context: BrowserContext }[] = [];

async function closeContextsFromEarlierTests(): Promise<void> {
  const current = test.info().testId;
  const stale = openContexts.filter((entry) => entry.testId !== current);
  await Promise.all(stale.map((entry) => entry.context.close().catch(() => {})));
  openContexts.splice(0, openContexts.length, ...openContexts.filter((entry) => entry.testId === current));
}

/** Signs up a fresh user in their own browser context and completes onboarding. */
export async function createUser(browser: Browser, label: string, displayName: string): Promise<TestUser> {
  await closeContextsFromEarlierTests();
  const context = await browser.newContext();
  openContexts.push({ testId: test.info().testId, context });
  const page = await context.newPage();
  const username = uniqueUsername(label);
  const email = `${username}@test.dev`;

  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Display name").fill(displayName);
  await expect(page.getByLabel("Timezone")).toBeEnabled();
  await page.getByRole("button", { name: "Continue" }).click();
  // Onboarding goes on to a first goal and groups (e2e/flows/onboarding.spec.ts covers
  // those steps); tests start from Home.
  await expect(page).toHaveURL(/\/welcome$/);
  await page.goto("/dashboard");

  return { page, email, username, displayName };
}

/** Fills in the onboarding form for a user who just signed up. */
export async function completeOnboarding(page: Page, username: string, displayName: string): Promise<void> {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Display name").fill(displayName);
  await expect(page.getByLabel("Timezone")).toBeEnabled();
  await page.getByRole("button", { name: "Continue" }).click();
}

export async function logIn(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function signOut(page: Page): Promise<void> {
  await page.locator("summary").filter({ hasText: "Account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

interface LocalAdmin {
  url: string;
  headers: Record<string, string>;
}

/** The LOCAL stack's service-role access, set only by playwright.flows.config.ts. */
function localAdmin(): LocalAdmin {
  const url = process.env.E2E_LOCAL_SUPABASE_URL;
  const key = process.env.E2E_LOCAL_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("This helper needs the local Supabase settings from playwright.flows.config.ts");
  }
  return { url, headers: { apikey: key, Authorization: `Bearer ${key}` } };
}

async function findLocalUserId(email: string): Promise<string> {
  const { url, headers } = localAdmin();
  const list = await fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers });
  const { users } = (await list.json()) as { users: { id: string; email: string }[] };
  const user = users.find((candidate) => candidate.email === email);
  if (!user) {
    throw new Error(`No local account for ${email}`);
  }
  return user.id;
}

/** Deletes an account through the LOCAL stack's admin API (simulates account deletion). */
export async function deleteAccount(email: string): Promise<void> {
  const { url, headers } = localAdmin();
  const userId = await findLocalUserId(email);
  const removal = await fetch(`${url}/auth/v1/admin/users/${userId}`, { method: "DELETE", headers });
  expect(removal.ok).toBe(true);
}

/**
 * The test machine's clock and the database's clock (in Docker) can differ by a moment,
 * so backdates add this much, or a session could end a second short of the minutes asked for.
 */
const CLOCK_SKEW_MARGIN_MS = 5_000;

/**
 * Moves the user's running session back in time on the LOCAL stack, as if it had been
 * running that many minutes (plus a few seconds of margin). Lets tests reach the 2-hour
 * check-in without waiting.
 */
export async function backdateRunningSession(email: string, minutes: number): Promise<void> {
  const { url, headers } = localAdmin();
  const userId = await findLocalUserId(email);
  const at = new Date(Date.now() - minutes * 60_000 - CLOCK_SKEW_MARGIN_MS).toISOString();
  const response = await fetch(`${url}/rest/v1/sessions?user_id=eq.${userId}&running_since=not.is.null`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ started_at: at, running_since: at }),
  });
  expect(response.ok).toBe(true);
  expect(((await response.json()) as unknown[]).length).toBe(1);
}

/** Creates a group from the current user's session and returns its URL path. */
export async function createGroup(user: TestUser, name: string): Promise<string> {
  await user.page.goto("/groups/new");
  await user.page.getByLabel("Group name").fill(name);
  await expect(user.page.getByLabel("Timezone")).toBeEnabled();
  await user.page.getByRole("button", { name: "Create group" }).click();
  await expect(user.page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(user.page.getByRole("heading", { name })).toBeVisible();
  return new URL(user.page.url()).pathname;
}

/** Invites a user by username from the admin's group page and has them accept. */
export async function inviteAndAccept(admin: TestUser, invitee: TestUser, groupPath: string): Promise<void> {
  await admin.page.goto(groupPath);
  await admin.page.getByLabel("Invite by username").fill(invitee.username);
  await admin.page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(admin.page.getByRole("status").filter({ hasText: `Invite sent to @${invitee.username}.` })).toBeVisible();
  await invitee.page.goto("/groups");
  await invitee.page.getByRole("button", { name: "Accept" }).click();
  await expect(invitee.page).toHaveURL(new RegExp(`${groupPath}$`));
}

export function timer(page: Page): Locator {
  return page.getByRole("region", { name: "Timer" });
}

/** Starts a session from the timer bar, on the given goal or the one already selected. */
export async function startSession(page: Page, goalLabel?: string): Promise<void> {
  if (goalLabel) {
    await timer(page).getByLabel("Goal for this session").selectOption({ label: goalLabel });
  }
  await timer(page).getByRole("button", { name: "Start" }).click();
  // Start opens the full-screen Locked In view; minimize it to get back to the page.
  await lockedInScreen(page).getByRole("button", { name: "Minimize" }).click();
  await expect(lockedInScreen(page)).toBeHidden();
  await expect(timer(page).getByText("Locked In")).toBeVisible();
}

/** The full-screen view that opens when a session starts. */
export function lockedInScreen(page: Page): Locator {
  return page.getByRole("dialog", { name: "Locked In" });
}

export async function endSession(page: Page): Promise<void> {
  await timer(page).getByRole("button", { name: "End session" }).click();
  await expect(timer(page).getByText("Off the Clock")).toBeVisible();
  await closeSessionComplete(page);
}

/** The sheet that opens when you end a session yourself. */
export function sessionCompleteSheet(page: Page): Locator {
  return page.getByRole("dialog", { name: "Session complete" });
}

export async function closeSessionComplete(page: Page): Promise<void> {
  await sessionCompleteSheet(page).getByRole("button", { name: "Done" }).click();
  await expect(sessionCompleteSheet(page)).toBeHidden();
}

/** Rate-limited actions and their window lengths (private.rate_limit_rule). */
const RATE_LIMIT_WINDOW_MS = {
  timer: 60_000,
  friend_request: 3_600_000,
  invite: 3_600_000,
} as const;

/**
 * Sets the user's count for an action to `count` on the LOCAL stack, so a test can reach a
 * rate limit without repeating the action. Fills the current window and the next one,
 * in case the database's clock crosses into it during the test.
 */
export async function useUpRateLimit(
  email: string,
  action: keyof typeof RATE_LIMIT_WINDOW_MS,
  count: number,
): Promise<void> {
  const { url, headers } = localAdmin();
  const userId = await findLocalUserId(email);
  const windowMs = RATE_LIMIT_WINDOW_MS[action];
  const current = Math.floor(Date.now() / windowMs) * windowMs;
  const rows = [current, current + windowMs].map((start) => ({
    user_id: userId,
    action,
    window_start: new Date(start).toISOString(),
    count,
  }));
  const response = await fetch(`${url}/rest/v1/rate_limits`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify(rows),
  });
  expect(response.ok).toBe(true);
}

/**
 * A password reset link for this account, made by the LOCAL stack's admin API (the same
 * link the reset email carries), as the path on this site it leads to.
 */
export async function recoveryLinkPath(email: string): Promise<string> {
  const { url, headers } = localAdmin();
  const response = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "recovery", email }),
  });
  expect(response.ok).toBe(true);
  const link = (await response.json()) as { hashed_token?: string; properties?: { hashed_token?: string } };
  const token = link.properties?.hashed_token ?? link.hashed_token;
  expect(token).toBeTruthy();
  return `/auth/confirm?token_hash=${token}&type=recovery`;
}

/** Whether an account with this email still exists on the LOCAL stack. */
export async function localAccountExists(email: string): Promise<boolean> {
  return findLocalUserId(email).then(
    () => true,
    () => false,
  );
}

/** How many profile photo files are stored under this user id on the LOCAL stack. */
export async function avatarFileCount(userId: string): Promise<number> {
  const { url, headers } = localAdmin();
  const response = await fetch(`${url}/storage/v1/object/list/avatars`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: `${userId}/`, limit: 100 }),
  });
  expect(response.ok).toBe(true);
  return ((await response.json()) as unknown[]).length;
}

/** The LOCAL account id for this email. */
export async function localUserId(email: string): Promise<string> {
  return findLocalUserId(email);
}
