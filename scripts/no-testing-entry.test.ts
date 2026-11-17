import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { noTestingEntry } from "./no-testing-entry.mjs";

const dir = mkdtempSync(join(tmpdir(), "sun-plugins-build-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const testingFile = resolve("node_modules/@tron-walletcli/plugin-sdk/dist/testing.mjs");

// Bundles an entry with the production options that matter here: the guard, and the default
// conditions plus the test one, so only the guard can refuse the import.
function bundle(source: string, plugins = [noTestingEntry]) {
  const entry = join(dir, `entry-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(join(dir, "helper.mjs"), 'export * from "@tron-walletcli/plugin-sdk/testing";\n');
  writeFileSync(entry, source);
  return build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    nodePaths: [resolve("node_modules")],
    conditions: ["wallet-cli-testing"],
    plugins,
  });
}

describe("noTestingEntry", () => {
  it.each([
    ["a direct import", 'import "@tron-walletcli/plugin-sdk/testing";'],
    ["an import deeper in the graph", 'import "./helper.mjs";'],
    ["an import of the file by path", `import ${JSON.stringify(testingFile)};`],
  ])("refuses %s of the SDK testing entry", async (_label, source) => {
    await expect(bundle(source)).rejects.toThrow(/is for tests only and must not be bundled/);
  });

  it("is what refuses it: the same graph bundles without the guard", async () => {
    await expect(bundle('import "./helper.mjs";', [])).resolves.toMatchObject({ errors: [] });
  });

  it("lets the host binding entries through", async () => {
    await expect(
      bundle('import { z } from "@tron-walletcli/plugin-sdk/cli"; console.log(z);'),
    ).resolves.toMatchObject({ errors: [] });
  });
});
