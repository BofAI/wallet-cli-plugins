import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

// Only tests resolve @tron-walletcli/plugin-sdk/testing; the production build refuses it.
const TESTING_CONDITION = "wallet-cli-testing";

export default defineConfig({
  test: {
    projects: [
      {
        ssr: { resolve: { conditions: [TESTING_CONDITION, ...defaultServerConditions] } },
        test: {
          name: "unit",
          include: ["packages/**/*.test.ts", "shared/**/*.test.ts", "scripts/**/*.test.ts"],
          setupFiles: ["test/setup.ts"],
        },
      },
      {
        test: {
          name: "e2e",
          include: ["test/e2e/**/*.test.ts"],
          globalSetup: ["test/e2e/global-setup.ts"],
          testTimeout: 120_000,
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
