// Every builtin network: the capability predicate and the adapter gate agree.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { ConfigLoader, NetworkRegistry } from "@tron-walletcli/plugin-sdk/testing";
import { x402Capabilities } from "./capabilities.js";
import { paywallTerms } from "../../../shared/application/use-cases/x402-paywall.js";
import { X402FacilitatorClient } from "../../../shared/adapters/outbound/x402/facilitator-client.js";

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

const PAY_TO = { tron: "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", evm: `0x${"0".repeat(39)}1` };
const ASSET = { tron: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", evm: `0x${"0".repeat(39)}2` };

const facilitator = new X402FacilitatorClient();
// Built as index.ts builds them.
const CAPABILITIES = x402Capabilities(
  (network, symbol) => facilitator.assetBySymbol(network, "exact", symbol) !== undefined,
);

const ADAPTER_GATES: Record<string, (network: NetworkDescriptor, explicitInputs: boolean) => void> =
  {
    "x402.serve": (n, explicit) => {
      paywallTerms(
        n,
        {
          payTo: PAY_TO[n.family],
          scheme: "exact",
          host: "127.0.0.1",
          port: 4020,
          facilitatorUrl: "https://facilitator.example",
          ...(explicit ? { asset: ASSET[n.family], decimals: 6 } : {}),
        },
        new X402FacilitatorClient(),
      );
    },
  };

describe("x402 capability predicates and adapter gates agree on every builtin network", () => {
  it("covers every builtin network and the conditional capabilities", () => {
    expect(builtinNetworks()).toHaveLength(9);
    expect(builtinNetworks().some((n) => CAPABILITIES["x402.serve"]!(n) === "needs-inputs")).toBe(
      true,
    );
  });

  it("supported networks pass the adapter gate", () => {
    for (const network of builtinNetworks())
      for (const [key, gate] of Object.entries(ADAPTER_GATES)) {
        if (CAPABILITIES[key]!(network) === "supported")
          expect(
            outcome(() => gate(network, true)),
            `${key} on ${network.id}`,
          ).toBe("pass");
      }
  });

  it("needs-inputs: the adapter needs the explicit inputs", () => {
    for (const network of builtinNetworks())
      for (const [key, gate] of Object.entries(ADAPTER_GATES)) {
        const label = `${key} on ${network.id}`;
        const support = CAPABILITIES[key]!(network);
        if (support === "needs-inputs") {
          expect(
            outcome(() => gate(network, false)),
            label,
          ).not.toBe("pass");
          expect(
            outcome(() => gate(network, true)),
            label,
          ).toBe("pass");
        }
        if (support === "supported")
          expect(
            outcome(() => gate(network, false)),
            label,
          ).toBe("pass");
      }
  });
});
