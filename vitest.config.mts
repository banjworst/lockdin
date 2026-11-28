import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same "@/..." import alias as tsconfig.json.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // Pure logic modules. Server code that talks to Supabase is covered by e2e tests.
      include: [
        "lib/validation/**/*.ts",
        "lib/auth/safe-next-path.ts",
        "lib/supabase/env.ts",
        "lib/errors.ts",
        "lib/timezones.ts",
        "lib/groups/errors.ts",
        "lib/groups/leave-outcome.ts",
        "lib/groups/link-expiry.ts",
        "lib/goals/format.ts",
        "lib/goals/errors.ts",
        "lib/goals/sharing.ts",
        "lib/weeks/format.ts",
      ],
      exclude: ["**/*.test.ts"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
