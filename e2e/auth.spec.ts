import { expect, test } from "@playwright/test";

test.describe("signed-out visitor", () => {
  test("sees the landing page with sign-up and log-in links", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "LockdIn" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Get started" })).toHaveAttribute("href", "/signup");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  test("is redirected from the dashboard to log in, keeping where they were going", async ({ page }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  });

  test("is redirected from onboarding to log in", async ({ page }) => {
    await page.goto("/onboarding");

    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);
  });

  test("can move between the log-in and sign-up forms", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Create an account" }).click();

    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  });

  test("sees password rules tick off while typing a new password", async ({ page }) => {
    await page.goto("/signup");
    const rules = page.locator("#password-rules");
    const password = page.getByLabel("Password");

    await password.fill("lockdin");
    await expect(rules.getByText("A lowercase letter")).toContainText("(done)");
    await expect(rules.getByText("An uppercase letter")).toContainText("(missing)");

    await password.fill("Lockd1n!");
    await expect(rules.locator("li", { hasText: "(missing)" })).toHaveCount(0);
  });

  test("cannot sign up with a password missing required characters", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill("weak-password-e2e@example.com");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.locator("#password-error")).toHaveText(
      "Password needs: an uppercase letter, a number, a special character, like ! @ # $.",
    );
    await expect(page).toHaveURL(/\/signup$/);
  });

  test("sees a clear error for wrong credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody-e2e@example.com");
    await page.getByLabel("Password").fill("wrong-password-123");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page.locator("form").getByRole("alert")).toHaveText("Email or password is incorrect.");
    await expect(page.getByLabel("Email")).toHaveValue("nobody-e2e@example.com");
  });

  test("sees an explanation when an email link fails", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=bogus&type=email");

    await expect(page).toHaveURL(/\/login\?error=confirm_failed$/);
    await expect(page.locator("form").getByRole("alert")).toContainText("invalid or has expired");
  });
});
