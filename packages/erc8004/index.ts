import type { PluginHost } from "@tron-walletcli/plugin-sdk";
import { AgentService } from "./application/use-cases/agent-service.js";
import { ERC8004_CAPABILITIES } from "./application/capabilities.js";
import { ERC8004_ERROR_CODES } from "./domain/errors.js";
import { registryContracts } from "./adapters/outbound/erc8004/registry-contracts.js";
import { SdkAgentRegistry } from "./adapters/outbound/erc8004/sdk-registry.js";
import { RegistrationLoader } from "./adapters/outbound/erc8004/registration-loader.js";
import { erc8004Commands } from "./adapters/inbound/commands.js";

export function register(host: PluginHost): void {
  const { contracts, gateways } = host.services;
  const service = new AgentService(
    registryContracts(contracts),
    new SdkAgentRegistry(contracts, gateways),
    new RegistrationLoader(),
  );
  host.errorCodes(ERC8004_ERROR_CODES);
  host.capabilities(ERC8004_CAPABILITIES);
  for (const command of erc8004Commands(service)) host.command(command);
}
