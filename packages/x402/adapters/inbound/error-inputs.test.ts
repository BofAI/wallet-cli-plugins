import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CliError } from "@tron-walletcli/plugin-sdk/domain";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/application";
import {
  AtomicFileStore,
  CommandRegistry,
  Keystore,
  PluginSigning,
  SignerResolver,
  StreamManager,
  createOutputFormatter,
  normalizeCliError,
  pluginCommandContext,
  processBroadcastGuard,
} from "@tron-walletcli/plugin-sdk/testing";
import { X402Service } from "../../application/use-cases/x402-service.js";
import { X402PaymentClient } from "../outbound/x402/payment-client.js";
import { unsentPaymentError } from "../outbound/x402/payment-error.js";
import { x402Commands } from "./commands.js";

// Registers the plugin's commands as the host does: each run gets the plugin context.
function registerX402Commands(registry: CommandRegistry, service: never): void {
  for (const command of x402Commands(() => service))
    registry.add({
      ...command,
      run: (ctx: never, net: never, input: never) =>
        command.run(pluginCommandContext(ctx), net, input),
    } as never);
}

function thrown(action: () => unknown): CliError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(CliError);
    return error as CliError;
  }
  throw new Error("expected a CLI error");
}

function render(error: CliError, mode: "text" | "json"): string {
  const frames: string[] = [];
  const streams = new StreamManager(
    mode,
    false,
    (s) => frames.push(s),
    (s) => frames.push(s),
  );
  // Match the runner's normalize-then-format path.
  createOutputFormatter(mode, streams, 0).error(normalizeCliError(error));
  return frames.join("");
}

describe("untrusted input in text errors (WALLETCLI-SEC-002)", () => {
  const roots: string[] = [];
  function root() {
    const path = mkdtempSync(join(tmpdir(), "error-inputs-"));
    roots.push(path);
    return path;
  }
  afterEach(() => {
    for (const path of roots.splice(0)) rmSync(path, { recursive: true, force: true });
  });

  const service = { pay: vi.fn() };
  const registry = new CommandRegistry();
  registerX402Commands(registry, service as never);
  const pay = registry.resolveNeutral(["x402", "pay"])!;
  const fileCommands = [
    {
      name: "x402 request body",
      run: (path: string) => pay.run({} as never, {} as never, { bodyFile: path }),
    },
  ];

  async function fileError(run: (path: string) => unknown, path: string) {
    let error: unknown;
    try {
      await run(path);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(CliError);
    const cliError = error as CliError;
    expect(render(cliError, "text").trimEnd()).not.toMatch(/[\n\r\u2028\u2029]/);
    expect(render(cliError, "text")).toContain("\\nFAKE_LOG");
    expect(JSON.parse(render(cliError, "json")).error.message).toContain(path);
    for (const fn of Object.values(service)) expect(fn).not.toHaveBeenCalled();
  }

  describe.each(fileCommands)("$name filename errors", ({ run }) => {
    it.each(["missing", "directory"])("escapes a %s path before formatting", async (kind) => {
      const path = join(root(), "input\nFAKE_LOG");
      if (kind === "directory") mkdirSync(path);
      await fileError(run, path);
    });
  });

  it.each([
    { name: "oversized request body", body: "x".repeat(1_048_577), run: fileCommands[0]!.run },
  ])("escapes an existing filename in $name validation", async ({ body, run }) => {
    const path = join(root(), "input\nFAKE_LOG");
    writeFileSync(path, body);
    await fileError(run, path);
  });

  it("preserves a keystore error's safe text through payment preparation", () => {
    const keystore = new Keystore(root(), new AtomicFileStore(), () => "unused");
    const resolver = new SignerResolver(keystore, {} as never, {} as never);
    const client = new X402Service(
      new X402PaymentClient(),
      new PluginSigning(resolver as never, {} as never),
      {} as never,
      {} as never,
      processBroadcastGuard,
      { now: () => Date.now() },
    );
    const error = thrown(() =>
      client.prepare({ activeAccount: "missing\nFAKE_LOG" } as never, { family: "tron" } as never),
    );
    expect(render(error, "text").trimEnd()).not.toContain("\n");
    expect(render(error, "text")).toContain("missing\\nFAKE_LOG");
    expect(JSON.parse(render(error, "json")).error).toMatchObject({
      message: "no account labelled 'missing\nFAKE_LOG'",
      details: { phase: "sign", paymentStatus: "not_sent" },
    });
  });
});

describe("x402 not-sent errors keep CLI input spelling", () => {
  const net = { id: "eip155:56", family: "evm", chainId: "56" } as never;
  const scope = { activeAccount: "payer", deadline: new CommandDeadline(0), emit() {} } as never;

  async function responseError(body: Uint8Array, contentType: string): Promise<CliError> {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(new Uint8Array(body), { headers: { "content-type": contentType } }),
    );
    const client = new X402Service(
      new X402PaymentClient(fetcher),
      new PluginSigning(
        { resolve: vi.fn(), assertCanSign: vi.fn() } as never as never,
        {} as never,
      ),
      {} as never,
      {} as never,
      processBroadcastGuard,
      { now: () => Date.now() },
    );
    const error = await client
      .pay(scope, net, { url: "https://api.example/resource", method: "GET", headers: [] })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(CliError);
    return error as CliError;
  }

  it.each([
    {
      name: "binary",
      body: new TextEncoder().encode("binary content"),
      contentType: "application/octet-stream",
      message:
        "binary response requires --out to save its bytes; check payment details before any further payment",
    },
    {
      name: "invalid UTF-8",
      body: Uint8Array.from([0xff, 0xfe]),
      contentType: "text/plain",
      message:
        "endpoint returned invalid UTF-8; --out is required to save raw bytes; check payment details before any further payment",
    },
  ])("renders the $name response error with --out", async ({ body, contentType, message }) => {
    const error = await responseError(body, contentType);
    expect(error.parts).toContainEqual({ input: "out" });
    expect(render(error, "text")).toContain(`]: ${message}\n`);
    expect(JSON.parse(render(error, "json")).error.message).toBe(message);
  });

  it.each([
    {
      sdk: "All payment requirements were rejected by spendControls.maxAmountPerPayment ($1, including USDT). Raise maxAmountPerPayment, set it to false to disable, set allowedAssets[].maxAmountPerPayment for a per-asset atomic cap, or set spendControls: false to disable all spend controls.",
      message:
        "payment exceeds the built-in $1 per-payment ceiling; pass --max-amount, or --max-raw-amount with --token or --asset, to authorize it",
    },
    {
      sdk: "All payment requirements were rejected by spendControls: only default assets or entries in spendControls.allowedAssets are allowed. Add an allowedAssets entry for non-default tokens, set allowedAssets: true, or set spendControls: false.",
      message:
        "no offered payment route uses an asset the built-in spend control allows; pass --max-amount, or --max-raw-amount with --token or --asset, to set the ceiling yourself",
    },
  ])("renders a spend-control refusal through the not-sent conversion", ({ sdk, message }) => {
    const error = unsentPaymentError(
      new Error(`Failed to create payment payload: ${sdk}`),
      "create_payment",
    );
    expect(render(error, "text")).toContain(`]: ${message}\n`);
    expect(JSON.parse(render(error, "json")).error).toMatchObject({
      message,
      details: { paymentStatus: "not_sent" },
    });
  });

  it("still replaces the reconcile advice when nothing was sent", () => {
    const error = unsentPaymentError(new Error("socket hang up"), "create_payment");
    expect(JSON.parse(render(error, "json")).error.message).toBe(
      "x402 request or payment failed; no payment was sent",
    );
  });
});
