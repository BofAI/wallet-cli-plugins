import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

// Only tests resolve @tron-walletcli/plugin-sdk/testing; the production build refuses it.
const TESTING_CONDITION = "wallet-cli-testing";
const ssr = { resolve: { conditions: [TESTING_CONDITION, ...defaultServerConditions] } };

// `e2e` runs every end-to-end test with the four plugins installed. `e2e-<name>` runs that plugin's
// files and the shared ones again with only that plugin installed; a shared test that uses another
// plugin is skipped there.
const SHARED = ["test/e2e/beta-*.test.ts", "test/e2e/protocol-*.test.ts"];
const e2e = (name: string, include: string[]) => ({
  ssr,
  test: {
    name,
    include,
    globalSetup: ["test/e2e/global-setup.ts"],
    testTimeout: 120_000,
    hookTimeout: 300_000,
  },
});

export default defineConfig({
  test: {
    projects: [
      {
        ssr,
        test: {
          name: "unit",
          include: ["packages/**/*.test.ts", "shared/**/*.test.ts", "scripts/**/*.test.ts"],
          setupFiles: ["test/setup.ts"],
        },
      },
      e2e("e2e", ["test/e2e/**/*.test.ts"]),
      ...["gasfree", "erc8004", "x402", "bai"].map((name) =>
        e2e(`e2e-${name}`, [`test/e2e/${name}.test.ts`, `test/e2e/${name}-*.test.ts`, ...SHARED]),
      ),
    ],
  },
});
