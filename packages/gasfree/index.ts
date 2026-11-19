import type { PluginHost } from "@tron-walletcli/plugin-sdk";
import { GasFreeClient } from "./adapters/outbound/gasfree/client.js";
import { GasFreeService } from "./application/use-cases/gasfree-service.js";
import { GASFREE_CAPABILITIES } from "./application/capabilities.js";
import { GASFREE_ERROR_CODES } from "./domain/errors.js";
import {
  gasFreeInfoSpec,
  gasFreeInfoTronBinding,
  gasFreeTraceSpec,
  gasFreeTraceTronBinding,
  gasFreeTransferSpec,
  gasFreeTransferTronBinding,
} from "./adapters/inbound/commands.js";

export function register(host: PluginHost): void {
  const { services } = host;
  const service = new GasFreeService(
    new GasFreeClient(services.config, services.broadcastGuard),
    services.gateways,
    services.signing,
    services.recipients,
    () => Date.now(),
  );
  host.errorCodes(GASFREE_ERROR_CODES);
  host.capabilities(GASFREE_CAPABILITIES);
  host.chainCommand(gasFreeInfoSpec, "tron", gasFreeInfoTronBinding(service));
  host.chainCommand(gasFreeTransferSpec, "tron", gasFreeTransferTronBinding(service));
  host.chainCommand(gasFreeTraceSpec, "tron", gasFreeTraceTronBinding(service));
}
