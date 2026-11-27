import { defineConfig, devices } from "@playwright/test";

// Matches `npm run dev`, so an already-running dev server is reused (Next allows one per project).
const PORT = 3000;
// Set E2E_BASE_URL to test a deployed site instead, e.g. the Vercel production URL.
const DEPLOYED_URL = process.env.E2E_BASE_URL;
const BASE_URL = DEPLOYED_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // Signed-in flows create accounts, so they run only via playwright.flows.config.ts
  // against the local Supabase stack. Never run them against a real project.
  testIgnore: ["flows/**"],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // PRD 12.5: the app must be usable on a phone browser.
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: DEPLOYED_URL
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
