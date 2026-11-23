// Installs the plugins of this run once into a template home, which each test copies into its own
// home. Project `e2e` installs all four; project `e2e-<name>` installs only that plugin.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { WALLET_CLI } from "./cli.js";

export const PLUGINS = ["gasfree", "erc8004", "x402", "bai"] as const;

declare module "vitest" {
  export interface ProvidedContext {
    templateHome: string;
    installedPlugins: string[];
  }
}

export default function setup(project: TestProject): () => void {
  const only = project.name.startsWith("e2e-") ? project.name.slice("e2e-".length) : undefined;
  const plugins = only ? [only] : [...PLUGINS];
  const home = mkdtempSync(join(tmpdir(), "wcli-protocol-template-"));
  for (const name of plugins) {
    execFileSync(process.execPath, [WALLET_CLI, "plugin", "install", `./packages/${name}`], {
      env: { ...process.env, WALLET_CLI_HOME: home },
      stdio: "pipe",
    });
  }
  project.provide("templateHome", home);
  project.provide("installedPlugins", plugins);
  return () => rmSync(home, { recursive: true, force: true });
}
