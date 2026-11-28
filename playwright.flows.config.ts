import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

// Signed-in flows against the LOCAL Supabase stack (`npx supabase start`), never the
// live project. Local auth skips email confirmation, so tests can create accounts.
// Runs a production build on its own port so it never collides with `npm run dev`.

const PORT = 3200;
const BASE_URL = `http://localhost:${PORT}`;

interface LocalSupabaseStatus {
  API_URL: string;
  PUBLISHABLE_KEY: string;
  /** The local stack's built-in demo service key (not a real secret). */
  SERVICE_ROLE_KEY: string;
}

function readLocalSupabase(): LocalSupabaseStatus {
  try {
    const output = execSync("npx supabase status --output json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return JSON.parse(output.slice(output.indexOf("{"))) as LocalSupabaseStatus;
  } catch {
    throw new Error("Local Supabase is not running. Start it with `npx supabase start`, then retry.");
  }
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

/** Refuses to run unless the target is the local stack: these tests create accounts. */
function assertLocal(status: LocalSupabaseStatus): void {
  const host = new URL(status.API_URL).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to run signed-in flows against ${host}. They must target local Supabase.`);
  }
}

const local = readLocalSupabase();
assertLocal(local);
// Spec files check this so they cannot run under any other Playwright config.
process.env.E2E_LOCAL_SUPABASE_URL = local.API_URL;
process.env.E2E_LOCAL_SERVICE_ROLE_KEY = local.SERVICE_ROLE_KEY;

export default defineConfig({
  testDir: "./e2e/flows",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  timeout: 60_000,
  // Every test signs up fresh users in parallel, and account creation is CPU-heavy in
  // the local auth server, so a save can briefly take over the default 5 seconds.
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    timezoneId: "America/Chicago",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next build && npx next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY,
    },
  },
});
