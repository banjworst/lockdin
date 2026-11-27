import { expect, test, type Browser, type Page } from "@playwright/test";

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

/** Signs up a fresh user in their own browser context and completes onboarding. */
export async function createUser(browser: Browser, label: string, displayName: string): Promise<TestUser> {
  const context = await browser.newContext();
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
  await expect(page).toHaveURL(/\/dashboard$/);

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
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** Deletes an account through the LOCAL stack's admin API (simulates account deletion). */
export async function deleteAccount(email: string): Promise<void> {
  const url = process.env.E2E_LOCAL_SUPABASE_URL;
  const key = process.env.E2E_LOCAL_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("deleteAccount needs the local Supabase settings from playwright.flows.config.ts");
  }
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const list = await fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers });
  const { users } = (await list.json()) as { users: { id: string; email: string }[] };
  const user = users.find((candidate) => candidate.email === email);
  if (!user) {
    throw new Error(`No local account for ${email}`);
  }
  const removal = await fetch(`${url}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers });
  expect(removal.ok).toBe(true);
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
  await expect(admin.page.getByRole("status").filter({ hasText: "Invite sent" })).toBeVisible();
  await invitee.page.goto("/groups");
  await invitee.page.getByRole("button", { name: "Accept" }).click();
  await expect(invitee.page).toHaveURL(new RegExp(`${groupPath}$`));
}
