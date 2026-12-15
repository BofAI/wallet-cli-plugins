import { setTimeout as delay } from "node:timers/promises";
import type { Host } from "@tron-walletcli/plugin-sdk";
import type { CommandContext } from "@tron-walletcli/plugin-sdk/cli";
import type { HostServices } from "@tron-walletcli/plugin-sdk/application";
import { networkBlock, type NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { gasfreeNetworkConfig, type GasFreeNetworkConfig } from "../../shared/domain/network.js";
import { X402_ERROR_CODES, X402_GASFREE_ERROR_CODES } from "./domain/x402-errors.js";
import { DEFAULT_X402_FACILITATOR_URL } from "../../shared/application/services/facilitator.js";
import { X402FacilitatorClient } from "../../shared/adapters/outbound/x402/facilitator-client.js";
import { X402PaymentClient } from "../../shared/adapters/outbound/x402/payment-client.js";
import { X402ProviderCatalog } from "../../shared/adapters/outbound/x402/provider-catalog.js";
import { createX402DaemonLog } from "../../shared/adapters/outbound/x402/daemon-log.js";
import { X402PaywallHttpServer } from "../../shared/adapters/inbound/http/paywall-server.js";
import { ManagedX402Server } from "../../shared/adapters/inbound/http/server-lifecycle.js";
import type { DaemonRole } from "../../shared/adapters/inbound/http/daemon.js";
import { X402Service } from "../../shared/application/use-cases/x402-service.js";
import { X402Permit2Approvals } from "../../shared/application/use-cases/x402-permit2-approval.js";
import { BaiClient } from "./adapters/outbound/bai/client.js";
import { BaiRechargeClient } from "./adapters/outbound/bai/recharge-client.js";
import { BAI_RECHARGE_ADDRESSES } from "./domain/recharge-addresses.js";
import { BaiService } from "./application/use-cases/bai-service.js";
import { BaiWalletBinding } from "./application/use-cases/bai-wallet-binding.js";
import { baiReportDelayMs } from "./application/use-cases/bai-report-delay.js";
import { BAI_CAPABILITIES } from "./application/capabilities.js";
import { baiCommands, baiRechargeCommand } from "./adapters/inbound/commands.js";
import { BAI_ERROR_CODES } from "./domain/errors.js";

// The GasFree service of a network, as the network's gasfree block resolves it.
function gasfreeOpenApi(network: NetworkDescriptor): GasFreeNetworkConfig | null | undefined {
  return gasfreeNetworkConfig(network, networkBlock(network, "gasfree"));
}

// A process that never runs a detached server.
const NO_DAEMON: DaemonRole = { child: false, childEnv: () => ({}) };

// Builds the x402 service for one command run from the host services.
function x402ServiceFactory(
  services: HostServices,
  facilitator: X402FacilitatorClient = new X402FacilitatorClient(),
  daemon: DaemonRole = NO_DAEMON,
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
  const { services } = host;
  const credentials = { baiApiKey: services.config.credential("baiApiKey") };
  const x402For = x402ServiceFactory(services);
  // B.AI pays through x402; both are built for the command run.
  const serviceFor = (ctx: CommandContext) =>
    new BaiService(
      new BaiClient(credentials),
      () => new Date(),
      x402For(ctx),
      new BaiWalletBinding(services.signing),
      new BaiRechargeClient(credentials),
      { facilitatorUrl: DEFAULT_X402_FACILITATOR_URL, payTo: BAI_RECHARGE_ADDRESSES },
      {
        initialDelayMs: baiReportDelayMs(process.env.WALLET_CLI_BAI_REPORT_DELAY_MS),
        wait: (ms, signal) => delay(ms, undefined, { signal }),
      },
      services.gateways,
      services.accounts,
    );
  host.errorCodes({ ...BAI_ERROR_CODES, ...X402_ERROR_CODES, ...X402_GASFREE_ERROR_CODES });
  host.capabilities(BAI_CAPABILITIES);
  host.command(baiRechargeCommand(serviceFor, credentials.baiApiKey));
  for (const command of baiCommands(serviceFor)) host.command(command);
}
