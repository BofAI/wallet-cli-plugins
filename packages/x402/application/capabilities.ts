import type { CapabilityPredicate } from "@tron-walletcli/plugin-sdk/application";
import type { NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { X402_SERVE_DEFAULT_TOKEN } from "../../../shared/application/x402-capabilities.js";

// Whether the facilitator registers the token symbol on the network.
export type TokenRegistered = (network: NetworkDescriptor, symbol: string) => boolean;

export function x402Capabilities(
  registered: TokenRegistered,
): Readonly<Record<string, CapabilityPredicate>> {
  return {
    // Without a default token the server needs an explicit token, or an asset with its decimals.
    "x402.serve": (network) =>
      registered(network, X402_SERVE_DEFAULT_TOKEN) ? "supported" : "needs-inputs",
  };
}
