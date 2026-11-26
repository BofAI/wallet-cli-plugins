// Packs the plugins of this run, serves them from a loopback npm registry, and installs them by
// package name once into a template home, which each test copies into its own home. Project `e2e`
// installs all four; project `e2e-<name>` installs only that plugin.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { TestProject } from "vitest/node";
import { WALLET_CLI } from "./cli.js";
import { startRegistryStub, type RegistryStub } from "./registry-stub.js";

export const PLUGINS = ["gasfree", "erc8004", "x402", "bai"] as const;

declare module "vitest" {
  export interface ProvidedContext {
    templateHome: string;
    installedPlugins: string[];
  }
}

const run = promisify(execFile);

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const only = project.name.startsWith("e2e-") ? project.name.slice("e2e-".length) : undefined;
  const plugins = only ? [only] : [...PLUGINS];
  const home = mkdtempSync(join(tmpdir(), "wcli-protocol-template-"));
  const packs = mkdtempSync(join(tmpdir(), "wcli-protocol-packs-"));
  let registry: RegistryStub | undefined;
  // The teardown, and the clean-up of a failed setup: each step runs even when an earlier one throws.
  const cleanup = async () => {
    try {
      await registry?.close();
    } finally {
      try {
        rmSync(home, { recursive: true, force: true });
      } finally {
        rmSync(packs, { recursive: true, force: true });
      }
    }
  };
  try {
    const packages = new Map<string, { version: string; tarball: Buffer }>();
    for (const name of plugins) {
      const dir = `packages/${name}`;
      const { name: pkg, version } = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
      const { stdout } = await run("npm", [
        "pack",
        `./${dir}`,
        "--pack-destination",
        packs,
        "--ignore-scripts",
        "--json",
      ]);
      const [{ filename }] = JSON.parse(stdout);
      packages.set(pkg, { version, tarball: readFileSync(join(packs, filename)) });
    }
    registry = await startRegistryStub(packages);
    // The stub answers only while this process is not blocked, so the CLI runs asynchronously.
    const cli = (args: string[]) =>
      run(process.execPath, [WALLET_CLI, ...args], {
        env: { ...process.env, WALLET_CLI_HOME: home },
      });
    await cli(["config", "pluginRegistry", registry.url]);
    for (const pkg of packages.keys()) await cli(["plugin", "install", pkg]);
    project.provide("templateHome", home);
    project.provide("installedPlugins", plugins);
  } catch (error) {
    // A failed setup reports its own error, not one from the clean-up.
    await cleanup().catch(() => {});
    throw error;
  }
  return cleanup;
}
