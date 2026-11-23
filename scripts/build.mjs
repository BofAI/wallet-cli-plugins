// Bundles each plugin into packages/<name>/dist/index.mjs with its dependencies inlined, then stamps
// the range of the installed SDK (^<major>.<minor>.0) into its package.json as sdkVersion, in the same
// run, so the entry and the stamp come from one SDK. wallet-cli answers the import of the four SDK runtime entries, so
// they stay external; the SDK root holds types only.
import { execFileSync } from "node:child_process";
import { copyFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { noTestingEntry } from "./no-testing-entry.mjs";
import { thirdPartyLicenses } from "./third-party-licenses.mjs";

const STAMP = "node_modules/@tron-walletcli/plugin-sdk/bin/stamp.mjs";
const SDK_RUNTIME = ["domain", "application", "cli", "http"].map(
  (e) => `@tron-walletcli/plugin-sdk/${e}`,
);
const PLUGINS =
  process.argv.length > 2 ? process.argv.slice(2) : ["gasfree", "erc8004", "x402", "bai"];

for (const name of PLUGINS) {
  const dir = `packages/${name}`;
  rmSync(`${dir}/dist`, { recursive: true, force: true });
  const { metafile } = await build({
    entryPoints: [`${dir}/index.ts`],
    outfile: `${dir}/dist/index.mjs`,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "warning",
    legalComments: "none",
    external: SDK_RUNTIME,
    plugins: [noTestingEntry],
    metafile: true,
    // CommonJS dependencies call require() for Node built-ins.
    banner: {
      js: 'import { createRequire as __pluginRequire } from "node:module"; const require = __pluginRequire(import.meta.url);',
    },
  });
  writeFileSync(`${dir}/dist/THIRD_PARTY_LICENSES.txt`, thirdPartyLicenses(metafile));
  copyFileSync("LICENSE", `${dir}/LICENSE`);
  execFileSync(process.execPath, [STAMP, `${dir}/package.json`], { stdio: "inherit" });
}
