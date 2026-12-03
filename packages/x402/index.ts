import type { Host } from "@tron-walletcli/plugin-sdk";
import type { HostServices } from "@tron-walletcli/plugin-sdk/application";
import type { CommandContext } from "@tron-walletcli/plugin-sdk/cli";
import { networkBlock, type NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { gasfreeNetworkConfig, type GasFreeNetworkConfig } from "../../shared/domain/network.js";
import { X402FacilitatorClient } from "../../shared/adapters/outbound/x402/facilitator-client.js";
import { X402PaymentClient } from "../../shared/adapters/outbound/x402/payment-client.js";
import { X402ProviderCatalog } from "../../shared/adapters/outbound/x402/provider-catalog.js";
import { createX402DaemonLog } from "../../shared/adapters/outbound/x402/daemon-log.js";
import { X402PaywallHttpServer } from "../../shared/adapters/inbound/http/paywall-server.js";
import { ManagedX402Server } from "../../shared/adapters/inbound/http/server-lifecycle.js";
import type { DaemonRole } from "../../shared/adapters/inbound/http/daemon.js";
import { X402Service } from "../../shared/application/use-cases/x402-service.js";
import { X402Permit2Approvals } from "../../shared/application/use-cases/x402-permit2-approval.js";
import { x402Commands } from "./adapters/inbound/commands.js";
import { x402Capabilities } from "./application/capabilities.js";
import { X402_ERROR_CODES, X402_GASFREE_ERROR_CODES } from "./domain/errors.js";

const DAEMON_CHILD = "WALLET_CLI_X402_DAEMON_CHILD";

// The GasFree service of a network, as the network's gasfree block resolves it.
function gasfreeOpenApi(network: NetworkDescriptor): GasFreeNetworkConfig | null | undefined {
  return gasfreeNetworkConfig(network, networkBlock(network, "gasfree"));
}

// Builds the x402 service for one command run from the host services.
function x402ServiceFactory(
  services: HostServices,
  facilitator: X402FacilitatorClient,
  daemon: DaemonRole,
): (ctx: CommandContext) => X402Service {
  const payments = new X402PaymentClient(undefined, undefined, {
    gasfreeApiKey: services.config.credential("gasfreeApiKey"),
    gasfreeApiSecret: services.config.credential("gasfreeApiSecret"),
    gasfreeOpenApi,
  });
  const catalog = new X402ProviderCatalog();
  const approvals = new X402Permit2Approvals(services.tronCalls);
  return () =>
    new X402Service(
      payments,
      services.signing,
      catalog,
      services.networks,
      services.broadcastGuard,
      () => Date.now(),
      {
        facilitator,
        host: new ManagedX402Server(
          new X402PaywallHttpServer(services.lifetime.log),
          createX402DaemonLog,
          services.lifetime,
          daemon,
        ),
      },
      approvals,
    );
}

export function register(host: Host): void {
  const facilitator = new X402FacilitatorClient();
  // A detached `x402 serve` runs this CLI again; the variable marks that child.
  const serviceFor = x402ServiceFactory(host.services, facilitator, {
    child: process.env[DAEMON_CHILD] === "1",
    childEnv: () => ({ ...process.env, [DAEMON_CHILD]: "1" }),
  });
  host.errorCodes({ ...X402_ERROR_CODES, ...X402_GASFREE_ERROR_CODES });
  host.capabilities(
    x402Capabilities(
      (network, symbol) => facilitator.assetBySymbol(network, "exact", symbol) !== undefined,
    ),
  );
  for (const command of x402Commands(serviceFor)) host.command(command);
}
