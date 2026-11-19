import { errorEnvelope } from "@tron-walletcli/plugin-sdk/testing";
import type { UsageError } from "@tron-walletcli/plugin-sdk/domain";
import { resolveAgentId } from "../../domain/agent.js";
import { describe, expect, it } from "vitest";
import { addPluginCommand, CommandRegistry } from "@tron-walletcli/plugin-sdk/testing";
import type { AgentService } from "../../application/use-cases/agent-service.js";
import { erc8004Commands } from "./commands.js";

function registerAgentCommands(registry: CommandRegistry, agents: AgentService) {
  for (const command of erc8004Commands(agents)) addPluginCommand(registry, command);
}

describe("ERC-8004 command surface", () => {
  it("registers exactly eight commands for EVM and TRON", () => {
    const registry = new CommandRegistry();
    registerAgentCommands(registry, {} as AgentService);
    const verbs = [
      "show",
      "register",
      "update",
      "transfer",
      "approve",
      "add-operator",
      "remove-operator",
      "operator-check",
    ];
    for (const verb of verbs) {
      const command = registry.resolveChain(["erc8004", verb]);
      expect(command?.spec.path).toEqual(["erc8004", verb]);
      expect(Object.keys(command?.families ?? {}).sort()).toEqual(["evm", "tron"]);
    }
    expect(
      registry.all().filter((command) => "spec" in command && command.spec.path[0] === "erc8004"),
    ).toHaveLength(8);
  });

  it("register takes only the externally-built URI plus transaction controls", () => {
    const registry = new CommandRegistry();
    registerAgentCommands(registry, {} as AgentService);
    const spec = registry.resolveChain(["erc8004", "register"])!.spec;
    expect(spec.positionals).toEqual([{ field: "uri" }]);
    expect(Object.keys(spec.baseFields.shape)).toEqual(["uri", "dryRun", "signOnly", "buildOnly"]);
  });
});

it("accepts a data JSON registration URI and rejects local file schemes", () => {
  const registry = new CommandRegistry();
  registerAgentCommands(registry, {} as AgentService);
  const schema = registry.resolveChain(["erc8004", "register"])!.spec.baseFields;
  expect(schema.safeParse({ uri: "data:application/json;base64,eyJuYW1lIjoiQSJ9" }).success).toBe(
    true,
  );
  expect(schema.safeParse({ uri: "file:///etc/passwd" }).success).toBe(false);
  expect(schema.safeParse({ uri: "https://user:password@example.com/agent.json" }).success).toBe(
    false,
  );
});

it("names the network flag when an agent ID prefix is not numeric", () => {
  let error: unknown;
  try {
    resolveAgentId("tron:abc:1", { id: "tron:728126428" } as never);
  } catch (caught) {
    error = caught;
  }
  expect(errorEnvelope(error as UsageError).message).toBe(
    "Agent ID prefixes require a numeric chain ID (for example tron:3448148188:170); use --network for aliases",
  );
});
