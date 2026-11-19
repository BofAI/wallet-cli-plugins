import { z, type PluginCommand } from "@tron-walletcli/plugin-sdk/cli";
import { isZeroAmount } from "@tron-walletcli/plugin-sdk/domain";
import type { GasFreeService } from "../../application/use-cases/gasfree-service.js";
import { GASFREE_DEFAULT_TOKEN } from "../../application/capabilities.js";
import { GasFreeFormatters } from "./render.js";

export const gasFreeInfoCommand = (service: GasFreeService): PluginCommand => ({
  path: ["gasfree", "info"],
  network: "optional",
  wallet: "optional",
  auth: "none",
  capability: "gasfree.info",
  requires: ["config gasfreeApiKey / gasfreeApiSecret"],
  summary: "Show GasFree address, activation status, nonce, balances, and fees",
  description:
    "Show this account's GasFree address, activation status, nonce, supported tokens, balances, and current token-denominated fees.",
  fields: z.object({}),
  examples: [{ cmd: "wallet-cli gasfree info" }],
  formatText: GasFreeFormatters.gasFreeInfo,
  families: {
    tron: {
      run: async (context, network) => service.info(context, network),
    },
  },
});

const transferFields = z.object({
  to: z.string().trim().min(1).max(128).describe("recipient TRON address or local contact name"),
  amount: z
    .string()
    .regex(/^\d+(\.\d+)?$/, "must be a positive decimal amount")
    .refine((value) => !isZeroAmount(value), "must be greater than zero")
    .describe("human token amount to transfer, in token units"),
  token: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .default(GASFREE_DEFAULT_TOKEN)
    .describe("token symbol supported by the GasFree provider"),
  dryRun: z
    .boolean()
    .default(false)
    .describe(
      "check token balance and the fee breakdown without unlocking, signing, or submitting",
    ),
});

export const gasFreeTransferCommand = (service: GasFreeService): PluginCommand => ({
  path: ["gasfree", "transfer"],
  network: "optional",
  wallet: "optional",
  auth: "conditional",
  broadcasts: true,
  capability: "gasfree.transfer",
  requires: ["config gasfreeApiKey / gasfreeApiSecret"],
  summary: "Sign and submit a TIP-712 GasFree token transfer",
  description:
    "Sign a GasFree PermitTransfer and submit it to the provider. No TRX is needed; --dry-run checks the token balance and fee breakdown without unlocking or signing.",
  fields: transferFields,
  examples: [
    {
      cmd: "wallet-cli gasfree transfer --to T... --amount 25 --password-stdin",
    },
    {
      cmd: "wallet-cli gasfree transfer --to alice --amount 25 --no-wait --password-stdin",
    },
  ],
  formatText: GasFreeFormatters.gasFreeTransfer,
  families: {
    tron: {
      run: async (context, network, input) => service.transfer(context, network, input),
    },
  },
});

const traceFields = z.object({
  traceId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/)
    .describe("trace id returned by `gasfree transfer`"),
});

export const gasFreeTraceCommand = (service: GasFreeService): PluginCommand => ({
  path: ["gasfree", "trace"],
  network: "optional",
  wallet: "none",
  auth: "none",
  capability: "gasfree.trace",
  requires: ["config gasfreeApiKey / gasfreeApiSecret"],
  positionals: [{ field: "traceId", placeholder: "traceId" }],
  summary: "Track a GasFree transfer by provider trace id",
  description:
    "Track a submitted GasFree transfer through WAITING, INPROGRESS, CONFIRMING, and the SUCCEED or FAILED terminal state.",
  fields: traceFields,
  examples: [
    {
      cmd: "wallet-cli gasfree trace 7f3e9a02-58c1-4d2e-b6a4-91d0c3f8e527",
    },
  ],
  formatText: GasFreeFormatters.gasFreeTrace,
  families: {
    tron: {
      run: async (context, network, input) =>
        service.trace(context.deadline, network, input.traceId),
    },
  },
});
