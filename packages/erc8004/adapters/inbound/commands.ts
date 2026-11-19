import { agentReceiptText, agentShowText, operatorCheckText } from "./render.js";
import { z } from "@tron-walletcli/plugin-sdk/cli";
import type { PluginCommand, PluginFamilyHandler } from "@tron-walletcli/plugin-sdk/cli";
import type { AgentService } from "../../application/use-cases/agent-service.js";
import { Schemas } from "@tron-walletcli/plugin-sdk/cli";
import { addressFamilyFieldsFor } from "./address-fields.js";
import {
  tronExpirationRefine,
  tronTxModeFields,
  txModeExclusive,
  txModeFields,
} from "@tron-walletcli/plugin-sdk/cli";
import type { ChainFamily } from "@tron-walletcli/plugin-sdk/domain";
import { DEFAULT_FEE_LIMIT_SUN } from "@tron-walletcli/plugin-sdk/domain";

const agentId = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .describe("agent token id, optionally chain-scoped");
const uri = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => {
    if (/^data:application\/json;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return true;
    try {
      const url = new URL(value);
      return (
        ["https:", "ipfs:"].includes(url.protocol) &&
        !!url.hostname &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "must be an HTTPS, IPFS, or base64 JSON data URI without credentials")
  .describe("URI of an agent registration document built and hosted outside wallet-cli");
const address = Schemas.address();

// A command without its family handlers, which need the service.
type AgentCommand = Omit<Extract<PluginCommand, { families: unknown }>, "families">;

const tronWriteFields = z.object({
  feeLimit: Schemas.positiveIntString()
    .default(DEFAULT_FEE_LIMIT_SUN)
    .describe("maximum energy fee to burn, in SUN"),
  ...tronTxModeFields,
});

// Fields each family adds to an ERC-8004 write.
const WRITE_FIELDS: Record<ChainFamily, typeof tronWriteFields | undefined> = {
  evm: undefined,
  tron: tronWriteFields,
};

function writeCommand(
  verb: string,
  fields: z.ZodObject<any>,
  positionals: { field: string }[],
  summary: string,
): AgentCommand {
  return {
    path: ["erc8004", verb],
    network: "optional",
    wallet: "optional",
    auth: "conditional",
    broadcasts: true,
    capability: "erc8004.identity.write",
    positionals,
    summary,
    fields: fields.extend(txModeFields),
    exclusive: [txModeExclusive],
    refine: tronExpirationRefine,
    examples: [],
    formatText: agentReceiptText,
  };
}

export const showCommand: AgentCommand = {
  path: ["erc8004", "show"],
  network: "optional",
  wallet: "none",
  auth: "none",
  capability: "erc8004.identity.read",
  formatText: agentShowText,
  positionals: [{ field: "id" }],
  summary: "Load one ERC-8004 Agent directly from the Identity Registry",
  fields: z.object({ id: agentId }),
  examples: [
    { cmd: "wallet-cli erc8004 show 123 --network nile" },
    { cmd: "wallet-cli erc8004 show eip155:97:123 --network bsc-testnet" },
  ],
};

export const registerCommand = writeCommand(
  "register",
  z.object({ uri }),
  [{ field: "uri" }],
  "Register an externally hosted Agent URI",
);
registerCommand.examples = [
  { cmd: "wallet-cli erc8004 register ipfs://bafy... --network nile --password-stdin" },
];

export const updateCommand = writeCommand(
  "update",
  z.object({ id: agentId, uri }),
  [{ field: "id" }, { field: "uri" }],
  "Update an Agent registration URI",
);

export const transferCommand = writeCommand(
  "transfer",
  z.object({ id: agentId, newOwner: address.describe("new owner address") }),
  [{ field: "id" }, { field: "newOwner" }],
  "Transfer Agent ownership",
);

const approveFields = z.object({
  id: agentId,
  operator: address.optional().describe("address approved for this Agent"),
  revoke: z.boolean().default(false).describe("clear the current per-Agent approval"),
});
export const approveCommand = writeCommand(
  "approve",
  approveFields,
  [{ field: "id" }, { field: "operator" }],
  "Approve or revoke an operator for one Agent",
);
approveCommand.refine = (value, context) => {
  tronExpirationRefine(value, context);
  if (!value.revoke && !value.operator) {
    context.addIssue({
      code: "custom",
      path: ["operator"],
      message: "is required unless --revoke is used",
    });
  }
  if (value.revoke && value.operator) {
    context.addIssue({
      code: "custom",
      path: ["operator"],
      message: "must be omitted with --revoke",
    });
  }
};

export const operatorAddCommand = writeCommand(
  "add-operator",
  z.object({ operator: address.describe("operator address") }),
  [{ field: "operator" }],
  "Give an operator access to all Agents owned by this account",
);

export const operatorRemoveCommand = writeCommand(
  "remove-operator",
  z.object({ operator: address.describe("operator address") }),
  [{ field: "operator" }],
  "Remove an owner-wide Agent operator",
);

export const operatorCheckCommand: AgentCommand = {
  path: ["erc8004", "operator-check"],
  network: "optional",
  wallet: "none",
  auth: "none",
  capability: "erc8004.identity.read",
  formatText: operatorCheckText,
  positionals: [{ field: "owner" }, { field: "operator" }],
  summary: "Check an owner-wide Agent operator approval",
  fields: z.object({
    owner: address.describe("Agent owner address"),
    operator: address.describe("operator address"),
  }),
  examples: [
    { cmd: "wallet-cli erc8004 operator-check T... T... --network nile" },
    { cmd: "wallet-cli erc8004 operator-check 0x... 0x... --network bsc-testnet" },
  ],
};

function handler(
  family: ChainFamily,
  run: PluginFamilyHandler["run"],
  addressFields: string[] = [],
  write = false,
): PluginFamilyHandler {
  const writeFields = write ? WRITE_FIELDS[family] : undefined;
  return {
    run,
    ...(writeFields ? { fields: writeFields } : {}),
    ...(addressFields.length ? { refine: addressFamilyFieldsFor(family, ...addressFields) } : {}),
  };
}
export function showEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) => {
      const { warnings, ...result } = await service.show(ctx.deadline, net, input.id);
      for (const warning of warnings ?? []) ctx.warn(warning);
      return result;
    },
    [],
    false,
  );
}
export function showTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) => {
      const { warnings, ...result } = await service.show(ctx.deadline, net, input.id);
      for (const warning of warnings ?? []) ctx.warn(warning);
      return result;
    },
    [],
    false,
  );
}
export function registerEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler("evm", async (ctx, net, input) => service.register(ctx, net, input), [], true);
}
export function registerTronHandler(service: AgentService): PluginFamilyHandler {
  return handler("tron", async (ctx, net, input) => service.register(ctx, net, input), [], true);
}
export function updateEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler("evm", async (ctx, net, input) => service.update(ctx, net, input), [], true);
}
export function updateTronHandler(service: AgentService): PluginFamilyHandler {
  return handler("tron", async (ctx, net, input) => service.update(ctx, net, input), [], true);
}
export function transferEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) => service.transfer(ctx, net, input),
    ["newOwner"],
    true,
  );
}
export function transferTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) => service.transfer(ctx, net, input),
    ["newOwner"],
    true,
  );
}
export function approveEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) => service.approve(ctx, net, input),
    ["operator"],
    true,
  );
}
export function approveTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) => service.approve(ctx, net, input),
    ["operator"],
    true,
  );
}
export function operatorAddEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) => service.operatorAdd(ctx, net, input),
    ["operator"],
    true,
  );
}
export function operatorAddTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) => service.operatorAdd(ctx, net, input),
    ["operator"],
    true,
  );
}
export function operatorRemoveEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) => service.operatorRemove(ctx, net, input),
    ["operator"],
    true,
  );
}
export function operatorRemoveTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) => service.operatorRemove(ctx, net, input),
    ["operator"],
    true,
  );
}
export function operatorCheckEvmHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "evm",
    async (ctx, net, input) =>
      service.operatorCheck(ctx.deadline, net, input.owner, input.operator),
    ["owner", "operator"],
    false,
  );
}
export function operatorCheckTronHandler(service: AgentService): PluginFamilyHandler {
  return handler(
    "tron",
    async (ctx, net, input) =>
      service.operatorCheck(ctx.deadline, net, input.owner, input.operator),
    ["owner", "operator"],
    false,
  );
}

// Every ERC-8004 command, with its handler per family, in registration order.
export function erc8004Commands(service: AgentService): PluginCommand[] {
  return (
    [
      [showCommand, showTronHandler, showEvmHandler],
      [registerCommand, registerTronHandler, registerEvmHandler],
      [updateCommand, updateTronHandler, updateEvmHandler],
      [transferCommand, transferTronHandler, transferEvmHandler],
      [approveCommand, approveTronHandler, approveEvmHandler],
      [operatorAddCommand, operatorAddTronHandler, operatorAddEvmHandler],
      [operatorRemoveCommand, operatorRemoveTronHandler, operatorRemoveEvmHandler],
      [operatorCheckCommand, operatorCheckTronHandler, operatorCheckEvmHandler],
    ] as const
  ).map(([command, tron, evm]) => ({
    ...command,
    families: { tron: tron(service), evm: evm(service) },
  }));
}
