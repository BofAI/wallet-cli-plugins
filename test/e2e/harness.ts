// A fresh home per test with the plugins of this run, and the CLI run against it.
import { afterAll, afterEach, beforeEach } from "vitest";
import { spawnSync, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AtomicFileStore, Keystore } from "@tron-walletcli/plugin-sdk/testing";
import { ENTRY_ARGS, newHome } from "./cli.js";
import { DETACHED } from "./detached.js";

export const MNEMONIC = "test test test test test test test test test test test junk";
export const TRON1 = "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7";
export const DEFAULT_PW = "testpw123A!";

export let testHome: string;
beforeEach(() => {
  testHome = newHome("wcli-");
});
afterEach(() => rmSync(testHome, { recursive: true, force: true }));

// password: null disables password stdin; otherwise the password replaces input.
export function run(args: string[], opts: { input?: string; password?: string | null } = {}) {
  const env: Record<string, string> = { ...process.env, WALLET_CLI_HOME: testHome } as Record<
    string,
    string
  >;
  delete env.MASTER_PASSWORD;
  const finalArgs = [...args];
  let stdin = opts.input;
  if (opts.password !== null) {
    finalArgs.push("--password-stdin");
    stdin = (opts.password ?? DEFAULT_PW) + "\n";
  }
  const r = spawnSync(process.execPath, [...ENTRY_ARGS, ...finalArgs], {
    input: stdin,
    encoding: "utf8",
    env,
    timeout: 25_000,
    ...DETACHED,
  } as SpawnSyncOptionsWithStringEncoding);
  let json: any;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    /* not JSON */
  }
  return { stdout: r.stdout, stderr: r.stderr, status: r.status, json };
}

const seedFixtures = new Map<string, { root: string; accountId: string }>();
afterAll(() => {
  for (const { root } of seedFixtures.values()) rmSync(root, { recursive: true, force: true });
});

// Seed directly because secret import requires a TTY.
export function seedWallet(label = "main") {
  let fixture = seedFixtures.get(label);
  if (!fixture) {
    const root = mkdtempSync(join(tmpdir(), "wcli-seed-fixture-"));
    const ks = new Keystore(root, new AtomicFileStore(), () => DEFAULT_PW);
    try {
      const { accountId } = ks.import({ secret: MNEMONIC, type: "seed", label });
      fixture = { root, accountId };
      seedFixtures.set(label, fixture);
    } catch (error) {
      rmSync(root, { recursive: true, force: true });
      throw error;
    }
  }
  // Each test gets its own encrypted copy; CLI unlocks still use the production KDF.
  cpSync(fixture.root, testHome, { recursive: true });
  return fixture.accountId;
}
