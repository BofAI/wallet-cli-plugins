// The wallet-cli build under test, and fresh homes with the plugins of this run installed.
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { inject } from "vitest";

export const WALLET_CLI = resolve(process.env.WALLET_CLI ?? "../wallet-cli/ts/dist/index.js");

export const ENTRY_ARGS = [WALLET_CLI];

export const INSTALLED: readonly string[] = inject("installedPlugins");

// A test runs only in the runs that install every plugin it uses.
export const has = (...plugins: string[]): boolean =>
  plugins.every((plugin) => INSTALLED.includes(plugin));

export const PLUGIN_OF_GROUP: Readonly<Record<string, string>> = {
  gasfree: "gasfree",
  "8004": "erc8004",
  x402: "x402",
  bai: "bai",
};

export function newHome(prefix: string): string {
  const home = mkdtempSync(join(tmpdir(), prefix));
  cpSync(inject("templateHome"), home, { recursive: true });
  return home;
}
