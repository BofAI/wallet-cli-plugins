// Every builtin network: the capability predicate and the adapter gate agree.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { ConfigLoader, NetworkRegistry } from "@tron-walletcli/plugin-sdk/testing";
import { ERC8004_CAPABILITIES } from "./capabilities.js";
import { SdkAgentRegistry } from "../adapters/outbound/erc8004/sdk-registry.js";

function builtinNetworks(): NetworkDescriptor[] {
  const home = mkdtempSync(join(tmpdir(), "capability-matrix-"));
  try {
    return new NetworkRegistry(ConfigLoader.load({ WALLET_CLI_HOME: home })).all();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function outcome(run: () => void): string {
  try {
    run();
    return "pass";
  } catch (error) {
    return (error as { code?: string }).code ?? "error";
  }
}

const ADAPTER_GATES: Record<string, (network: NetworkDescriptor) => void> = {
  "erc8004.identity.read": (n) => new SdkAgentRegistry({} as never, {} as never).registry(n),
  "erc8004.identity.write": (n) => new SdkAgentRegistry({} as never, {} as never).registry(n),
};

describe("ERC-8004 capability predicates and adapter gates agree on every builtin network", () => {
  it("covers every builtin network", () => {
    expect(builtinNetworks()).toHaveLength(9);
  });

  it("supported networks pass the adapter gate", () => {
    for (const network of builtinNetworks())
      for (const [key, gate] of Object.entries(ADAPTER_GATES)) {
        if (ERC8004_CAPABILITIES[key]!(network) === "supported")
          expect(
            outcome(() => gate(network)),
            `${key} on ${network.id}`,
          ).toBe("pass");
      }
  });
});
