import { HostSigning } from "@tron-walletcli/plugin-sdk/testing";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/testing";
import { DeadlineExpiredError } from "@tron-walletcli/plugin-sdk/application";
import { afterEach, describe, expect, it, vi } from "vitest";
import { X402Service } from "./x402-service.js";
import { X402_PLACEHOLDER_RESOURCE_URL } from "./x402-paywall.js";
import type { Paywall } from "./x402-paywall.js";
import { X402Permit2Approvals } from "./x402-permit2-approval.js";
import type { ProviderCatalogPort } from "../ports/provider-catalog.js";
import type { X402Inspection, X402PaidResult } from "../ports/x402-payment.js";
import type { X402ServeDetails } from "../ports/x402-server.js";
import type { X402ListenOptions, X402Paywall } from "../contracts/x402-paywall.js";
import type { DispatchCheck } from "@tron-walletcli/plugin-sdk/application";
import { ExecutionError, WalletError } from "@tron-walletcli/plugin-sdk/domain";
import { processBroadcastGuard } from "@tron-walletcli/plugin-sdk/testing";

const NO_DEADLINE = new CommandDeadline(0);

const scope = { deadline: NO_DEADLINE, activeAccount: "payer" } as never;
const network = { id: "eip155:56", family: "evm" } as never;
const input = { url: "https://example.test", method: "GET", headers: [] };
const PAY_TO = "0x2222222222222222222222222222222222222222";

function fixture(failure?: "prepare" | "resolve" | "pay") {
  const pay = vi.fn(async () => {
    if (failure === "pay") throw new Error("settlement failed");
    return { settled: true } as X402PaidResult;
  });
  const close = vi.fn(async () => {});
  const request = vi.fn(async () => ({
    kind: "payment-required" as const,
    inspection: { dryRun: true, selected: { asset: "0xasset", amount: "1" } } as X402Inspection,
    pay,
    close,
  }));
  const facts = vi.fn(() => ({ tokenDecimals: (): number | undefined => undefined }));
  const signers = {
    assertCanSign: vi.fn(),
    prepare: vi.fn(() => {
      if (failure === "prepare") throw new WalletError("watch_only_no_signer", "cannot sign");
    }),
    resolve: vi.fn(() => {
      if (failure === "resolve") throw new WalletError("watch_only_no_signer", "cannot sign");
      return { address: "payer", kind: "software", sign: vi.fn(), signTypedData: vi.fn() };
    }),
  };
  const catalog = {
    list: vi.fn(async () => ({ results: [], pagination: {} })),
    show: vi.fn(async () => ({ fqn: "a/b" })),
    endpoints: vi.fn(async () => ({ endpoints: [] })),
    update: vi.fn(async () => ({ updated: true })),
  } as unknown as ProviderCatalogPort;
  const serverClose = vi.fn(async () => {});
  const start = vi.fn(async (paywall: X402Paywall) => ({
    details: {
      payUrl: input.url,
      asset: "0xasset",
      rawAmount: "10000000",
      resourceUrl: (paywall as Paywall).terms.resourceUrl ?? input.url,
    } as X402ServeDetails,
    close: serverClose,
  }));
  const service = new X402Service(
    { request, facts },
    new HostSigning(signers as never, {} as never),
    catalog,
    { resolve: vi.fn() },
    processBroadcastGuard,
    () => Date.now(),
    {
      facilitator: {
        assetBySymbol: () => ({ symbol: "USDT", address: "0xasset", decimals: 6 }),
        assetByAddress: () => undefined,
        offer: vi.fn(),
      },
      host: { start },
    },
  );
  return { service, request, pay, close, signers, catalog, serverClose, start, facts };
}

describe("X402Service", () => {
  it.each(["0", (1n << 256n).toString()])(
    "refuses a GasFree raw fee ceiling of %s before any request",
    async (maxGasfreeFeeRaw) => {
      const f = fixture();
      await expect(
        f.service.pay(scope, network, { ...input, maxGasfreeFeeRaw }),
      ).rejects.toMatchObject({ code: "invalid_amount" });
      expect(f.request).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])("selects the operation in application (dryRun=%s)", async (dryRun) => {
    const f = fixture();
    await expect(f.service.pay(scope, network, { ...input, dryRun })).resolves.toMatchObject(
      dryRun ? { dryRun: true } : { settled: true },
    );
    expect(f.request).toHaveBeenCalledWith(scope, network, input, expect.anything());
    expect(f.pay).toHaveBeenCalledTimes(dryRun ? 0 : 1);
    expect(f.signers.assertCanSign).toHaveBeenCalledTimes(dryRun ? 0 : 1);
    expect(f.signers.resolve).toHaveBeenCalledTimes(dryRun ? 0 : 1);
    expect(f.signers.prepare).not.toHaveBeenCalled();
    if (!dryRun)
      expect(f.pay).toHaveBeenCalledWith({
        payer: {
          address: "payer",
          signTypedData: expect.any(Function),
          signTransaction: expect.any(Function),
          signPermit2Approval: expect.any(Function),
        },
        approver: { approve: expect.any(Function) },
        selectPayment: expect.any(Function),
        guard: processBroadcastGuard,
        submit: { signal: expect.any(AbortSignal), assertDispatchable: expect.any(Function) },
        limits: { gasfreeFeeCapped: false },
      });
    expect(f.close).toHaveBeenCalledOnce();
  });

  it("fails closed when a payment needs an approval and no approval path is wired", async () => {
    const f = fixture();
    await f.service.pay(scope, network, input);
    const [{ approver }] = f.pay.mock.calls[0] as unknown as [
      { approver: { approve(request: unknown): Promise<unknown> } },
    ];
    await expect(approver.approve({})).rejects.toMatchObject({ code: "internal_error" });
  });

  it("prepares credentials only on explicit prepare", () => {
    const f = fixture();
    f.service.prepare(scope, network);
    expect(f.signers.prepare).toHaveBeenCalledWith("payer", "evm");
    expect(f.request).not.toHaveBeenCalled();
  });

  it("classifies preparation failures before any HTTP request", () => {
    const f = fixture("prepare");
    expect(() => f.service.prepare(scope, network)).toThrow(
      expect.objectContaining({
        code: "watch_only_no_signer",
        details: { phase: "sign", paymentStatus: "not_sent", retryPayment: false },
      }),
    );
    expect(f.request).not.toHaveBeenCalled();
  });

  it("releases the resource when payer creation fails", async () => {
    const f = fixture("resolve");
    await expect(f.service.pay(scope, network, input)).rejects.toMatchObject({
      code: "watch_only_no_signer",
      details: { phase: "create_payment", paymentStatus: "not_sent", retryPayment: false },
    });
    expect(f.pay).not.toHaveBeenCalled();
    expect(f.close).toHaveBeenCalledOnce();
  });

  it("delegates catalog operations", async () => {
    const { service, catalog } = fixture();
    await service.providerList(NO_DEADLINE, { limit: 20, offset: 0 });
    await service.providerShow(NO_DEADLINE, "a/b");
    await service.providerEndpoints(NO_DEADLINE, "a/b");
    await service.providerUpdate(NO_DEADLINE);
    expect(catalog.list).toHaveBeenCalledWith({ limit: 20, offset: 0 }, expect.anything());
  });
});

it.each([undefined, "pay", "resolve"] as const)(
  "closes the roundtrip server (failure=%s)",
  async (failure) => {
    const f = fixture(failure);
    const result = f.service.roundtrip(scope, network, {
      payTo: PAY_TO,
      amount: "10",
      token: "USDT",
      scheme: "exact",
      host: "127.0.0.1",
      port: 0,
      facilitatorUrl: "https://facilitator.example",
    });
    if (failure) await expect(result).rejects.toThrow();
    else await expect(result).resolves.toMatchObject({ pay: { settled: true } });
    expect(f.request).toHaveBeenCalledWith(
      scope,
      network,
      expect.objectContaining({
        url: input.url,
        token: "USDT",
        scheme: "exact",
        expectedPayTo: PAY_TO,
        asset: "0xasset",
        exactRawAmount: "10000000",
      }),
      expect.anything(),
    );
    expect(f.start).toHaveBeenCalledWith(
      expect.anything(),
      {
        host: "127.0.0.1",
        port: 0,
        accessLog: "diagnostic",
        daemon: false,
        persistent: false,
      },
      NO_DEADLINE,
    );
    expect(f.close).toHaveBeenCalledOnce();
    expect(f.serverClose).toHaveBeenCalledOnce();
  },
);

it("requests the advertised HTTPS resource when roundtrip has a public URL", async () => {
  const f = fixture();
  const resourceUrl = "https://merchant.example/qa/pay";
  await expect(
    f.service.roundtrip(scope, network, {
      payTo: PAY_TO,
      token: "USDT",
      scheme: "exact",
      host: "127.0.0.1",
      port: 4020,
      facilitatorUrl: "https://facilitator.bankofai.io",
      resourceUrl,
    }),
  ).resolves.toMatchObject({ pay: { settled: true } });
  expect(f.request).toHaveBeenCalledWith(
    scope,
    network,
    expect.objectContaining({ url: resourceUrl, expectedResourceUrl: resourceUrl }),
    expect.anything(),
  );
});

it("requests the local listener and checks the placeholder for the official facilitator", async () => {
  const f = fixture();
  await expect(
    f.service.roundtrip(
      scope,
      network,
      {
        payTo: PAY_TO,
        token: "USDT",
        scheme: "exact",
        host: "127.0.0.1",
        port: 4020,
        facilitatorUrl: "https://facilitator.bankofai.io",
      },
      { requireOfficialResource: true },
    ),
  ).resolves.toMatchObject({ pay: { settled: true } });
  expect(f.request).toHaveBeenCalledWith(
    scope,
    network,
    expect.objectContaining({
      url: input.url,
      expectedResourceUrl: X402_PLACEHOLDER_RESOURCE_URL,
    }),
    expect.anything(),
  );
});

it("inspects roundtrip without preparing or obtaining a payer", async () => {
  const f = fixture();
  await expect(
    f.service.roundtrip(scope, network, {
      payTo: PAY_TO,
      amount: "10",
      token: "USDT",
      scheme: "exact",
      dryRun: true,
      host: "127.0.0.1",
      port: 0,
      facilitatorUrl: "https://facilitator.example",
    }),
  ).resolves.toMatchObject({ pay: { dryRun: true } });
  expect(f.signers.prepare).not.toHaveBeenCalled();
  expect(f.signers.resolve).not.toHaveBeenCalled();
  expect(f.pay).not.toHaveBeenCalled();
  expect(f.close).toHaveBeenCalledOnce();
  expect(f.serverClose).toHaveBeenCalledOnce();
});

describe("payer limits", () => {
  function limited(selectedAmount: string, decimals: number | undefined) {
    const pay = vi.fn(async () => ({ settled: true }) as X402PaidResult);
    const close = vi.fn(async () => {});
    const request = vi.fn(async () => ({
      kind: "payment-required" as const,
      inspection: {
        dryRun: true,
        selected: { asset: "0xasset", amount: selectedAmount },
      } as unknown as X402Inspection,
      pay,
      close,
    }));
    const signers = {
      assertCanSign: vi.fn(),
      resolve: vi.fn(() => ({ address: "payer", kind: "software" })),
    };
    const service = new X402Service(
      { request, facts: () => ({ tokenDecimals: () => decimals }) },
      new HostSigning(signers as never, {} as never),
      {} as ProviderCatalogPort,
      { resolve: vi.fn() },
      processBroadcastGuard,
      () => Date.now(),
    );
    return { service, request, pay, close };
  }

  it("converts a whole-token ceiling with the selected asset's precision", async () => {
    const f = limited("1000000", 6);
    await f.service.pay(scope, network, { ...input, maxAmount: "1" });
    expect(f.pay).toHaveBeenCalledWith(
      expect.objectContaining({
        limits: { maxRawAmount: "1000000", limitAsset: "0xasset", gasfreeFeeCapped: false },
      }),
    );
    expect((f.request.mock.calls[0] as unknown[])[2]).not.toHaveProperty("maxAmount");
  });

  it.each([
    [{ maxAmount: "0.999999" }, "amount_exceeds_limit"],
    [{ maxRawAmount: "999999", token: "USDT" }, "amount_exceeds_limit"],
  ])("refuses %j before signing, in dry-run as well", async (limit, code) => {
    for (const dryRun of [false, true]) {
      const f = limited("1000000", 6);
      await expect(
        f.service.pay(scope, network, { ...input, ...limit, dryRun }),
      ).rejects.toMatchObject({
        code,
        details: { phase: "challenge", paymentStatus: "not_sent", retryPayment: false },
      });
      expect(f.pay).not.toHaveBeenCalled();
      expect(f.close).toHaveBeenCalledOnce();
    }
  });

  it("needs a known precision for a whole-token ceiling", async () => {
    const f = limited("1", undefined);
    await expect(f.service.pay(scope, network, { ...input, maxAmount: "1" })).rejects.toMatchObject(
      {
        code: "invalid_option",
        message: "--max-amount requires a known token or explicit --decimals",
        details: { paymentStatus: "not_sent" },
      },
    );
  });

  it.each([
    [{ maxRawAmount: "1" }, "invalid_option"],
    [{ maxRawAmount: "0", token: "USDT" }, "invalid_amount"],
    [{ maxAmount: "0" }, "invalid_amount"],
    [{ asset: "0xasset", decimals: 19 }, "invalid_value"],
  ])("refuses %j before any request", async (extra, code) => {
    const f = limited("1", 6);
    await expect(f.service.pay(scope, network, { ...input, ...extra })).rejects.toMatchObject({
      code,
    });
    expect(f.request).not.toHaveBeenCalled();
  });

  it("records a GasFree fee ceiling for the payment adapter", async () => {
    const f = limited("1", 6);
    await f.service.pay(scope, network, { ...input, maxGasfreeFeeRaw: "5" });
    expect(f.pay).toHaveBeenCalledWith(
      expect.objectContaining({ limits: { gasfreeFeeCapped: true } }),
    );
  });
});

describe("roundtrip failures before the payment request", () => {
  const roundtripInput = {
    payTo: PAY_TO,
    amount: "10",
    token: "USDT",
    scheme: "exact" as const,
    host: "127.0.0.1",
    port: 0,
    facilitatorUrl: "https://facilitator.example",
  };

  it.each([
    ["a port in use", new ExecutionError("port_in_use", "in use"), "port_in_use"],
    ["an unclassified error", new Error("EACCES"), "internal_error"],
    ["a deadline refusal", new DeadlineExpiredError(), "timeout"],
  ])("reports a paywall host start failure (%s) as not sent", async (_case, failure, code) => {
    const f = fixture();
    f.start.mockRejectedValueOnce(failure);
    const error = (await f.service
      .roundtrip(scope, network, roundtripInput)
      .catch((e: unknown) => e)) as { code: string; details: object };
    expect(error).toMatchObject({
      code,
      details: { paymentStatus: "not_sent", retryPayment: false },
    });
    expect(error.details).not.toHaveProperty("outcome");
    expect(error instanceof DeadlineExpiredError).toBe(failure instanceof DeadlineExpiredError);
    expect(f.request).not.toHaveBeenCalled();
  });

  it("reports a limit check failure before the paid request as not sent", async () => {
    const f = fixture();
    f.facts.mockReturnValue({ tokenDecimals: () => 18 });
    const error = (await f.service
      .roundtrip(scope, network, {
        ...roundtripInput,
        token: undefined,
        asset: "0x55d398326f99059fF775485246999027B3197955",
        decimals: 6,
      })
      .catch((e: unknown) => e)) as { code: string; details: object };
    expect(error).toMatchObject({
      code: "invalid_option",
      details: { paymentStatus: "not_sent", retryPayment: false },
    });
    expect(error.details).not.toHaveProperty("outcome");
    expect(f.start).toHaveBeenCalledOnce();
    expect(f.request).not.toHaveBeenCalled();
    expect(f.serverClose).toHaveBeenCalledOnce();
  });

  it("reports a submit-admission refusal before the paid request as not sent", async () => {
    const f = fixture();
    const deadline = new CommandDeadline(1999);
    const error = (await f.service
      .roundtrip({ deadline, activeAccount: "payer" } as never, network, roundtripInput)
      .catch((e: unknown) => e)) as { code: string; details: object };
    deadline.dispose();
    expect(error).toMatchObject({
      code: "timeout",
      details: { phase: "payment_request", paymentStatus: "not_sent", retryPayment: false },
    });
    expect(error).toBeInstanceOf(DeadlineExpiredError);
    expect(error.details).not.toHaveProperty("outcome");
    expect(f.pay).not.toHaveBeenCalled();
  });

  it("reports a pay submit-admission refusal with its phase and payment status", async () => {
    const f = fixture();
    const deadline = new CommandDeadline(1999);
    const error = (await f.service
      .pay({ deadline, activeAccount: "payer" } as never, network, input)
      .catch((e: unknown) => e)) as { code: string; details: object };
    deadline.dispose();
    expect(error).toBeInstanceOf(DeadlineExpiredError);
    expect(error).toMatchObject({
      code: "timeout",
      details: { phase: "payment_request", paymentStatus: "not_sent", retryPayment: false },
    });
    expect(error.details).not.toHaveProperty("outcome");
    expect(f.pay).not.toHaveBeenCalled();
    expect(f.close).toHaveBeenCalledOnce();
  });
});

describe("X402Service.serve", () => {
  const USDT = {
    symbol: "USDT",
    address: "0x55d398326f99059fF775485246999027B3197955",
    decimals: 18,
  };
  const serveInput = {
    payTo: PAY_TO,
    amount: "0.01",
    token: "USDT",
    scheme: "exact" as const,
    host: "127.0.0.1",
    port: 0,
    facilitatorUrl: "https://fake.invalid",
  };

  // Serves with a 5 s command deadline and starts one paid request whose verify waits for release().
  async function servedRequest(requestTimeoutMs: number) {
    const checks: DispatchCheck[] = [];
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const offer = {
      requirement: {
        scheme: "exact",
        network: "eip155:56",
        amount: "10000000000000000",
        asset: USDT.address,
        payTo: PAY_TO,
        maxTimeoutSeconds: 300,
        extra: {},
      },
      encodeChallenge: () => "challenge",
      verify: vi.fn(async (_signature: string, check: DispatchCheck) => {
        checks.push(check);
        await released;
        return { accepted: true as const };
      }),
      settle: vi.fn(async () => ({
        accepted: true as const,
        transaction: "0xtx",
        receiptHeader: "receipt",
      })),
    };
    let served: X402Paywall | undefined;
    const start = vi.fn(async (paywall: X402Paywall, _options: X402ListenOptions) => {
      served = paywall;
      return { details: {} as X402ServeDetails, close: async () => {} };
    });
    const service = new X402Service(
      {} as never,
      new HostSigning({} as never, {} as never),
      {} as ProviderCatalogPort,
      { resolve: vi.fn() },
      processBroadcastGuard,
      () => Date.now(),
      {
        facilitator: {
          assetBySymbol: () => USDT,
          assetByAddress: () => USDT,
          offer: vi.fn(async () => offer),
        } as never,
        host: { start },
      },
    );
    const command = new CommandDeadline(5000);
    await service.serve(command, network, serveInput, requestTimeoutMs);
    command.dispose();
    expect(start.mock.calls[0]![1]).toMatchObject({ persistent: true });
    const open = await served!.open(NO_DEADLINE);
    const pending = open.handlePaymentRequest("sig", new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    return { check: checks[0]!, finish: () => (release(), pending) };
  }

  afterEach(() => vi.useRealTimers());

  it("gives each request of the persistent server the request limit, not the command's", async () => {
    vi.useFakeTimers();
    const { check, finish } = await servedRequest(7000);
    await vi.advanceTimersByTimeAsync(6999);
    expect(check.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(check.signal.aborted).toBe(true);
    await finish();
  });

  it("gives requests no limit with 0", async () => {
    vi.useFakeTimers();
    const { check, finish } = await servedRequest(0);
    await vi.advanceTimersByTimeAsync(10_000_000);
    expect(check.signal.aborted).toBe(false);
    await expect(finish()).resolves.toMatchObject({ kind: "paid" });
  });

  it.each([-1, 1.5, 2_147_483_648])("refuses a request limit of %s", async (ms) => {
    await expect(servedRequest(ms)).rejects.toMatchObject({
      code: "invalid_value",
      message: expect.stringContaining("from 0 to 2147483647"),
    });
  });
});

describe("X402Service Permit2 approve intent", () => {
  const EVM = { id: "eip155:11155111", family: "evm" } as never;
  const EVM_PERMIT2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
  // Ethereum Sepolia USDC is outside the address book; Base Sepolia USDC is registered.
  const PINNED = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
  const REGISTERED = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
  const TRON = { id: "tron:3448148188", family: "tron" } as never;
  const TRON_PAYER = "TCLBgkbfVkJroVBJVqBEsxtPNQEQMTQCLQ";
  const TRON_PERMIT2 = "TYQuuhGbEMxF7nZxUHV3uHJxAVVAegNU9h";
  const TRON_ROUTE = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf";
  const TRON_REGISTERED = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

  async function paid(
    net: unknown,
    spender: string,
    selectedAsset: string,
    inspected = selectedAsset,
  ) {
    // The SDK's selection may differ from the first offer that inspection shows.
    const pay = vi.fn(async (options: { selectPayment(asset: string): void }) => {
      options.selectPayment(selectedAsset);
      return { settled: true } as X402PaidResult;
    });
    const payments = {
      request: vi.fn(async () => ({
        kind: "payment-required" as const,
        inspection: {
          dryRun: true,
          selected: { asset: inspected, amount: "1" },
        } as X402Inspection,
        pay,
        close: vi.fn(async () => {}),
      })),
      facts: () => ({ permit2: { spender }, tokenDecimals: () => 6 }),
    };
    const signing = {
      assertCanSign: vi.fn(),
      prepare: vi.fn(),
      signerAddress: () => TRON_PAYER,
      sign: vi.fn(async () => "signed"),
    };
    const run = vi.fn(async () => ({ stage: "confirmed", txId: "ab".repeat(32) }));
    const service = new X402Service(
      payments as never,
      signing as never,
      {} as ProviderCatalogPort,
      { resolve: vi.fn() },
      processBroadcastGuard,
      () => Date.now(),
      undefined,
      new X402Permit2Approvals({ run } as never),
    );
    const payScope = {
      deadline: NO_DEADLINE,
      activeAccount: "payer",
      emit: vi.fn(),
      warn: vi.fn(),
    };
    await service.pay(payScope as never, net as never, input);
    const [options] = pay.mock.calls[0]! as unknown as [
      {
        payer: {
          signTransaction(tx: unknown, decoded: unknown): Promise<unknown>;
          signPermit2Approval(tx: unknown, decoded: unknown): Promise<unknown>;
        };
        approver: { approve(request: unknown): Promise<unknown> };
      },
    ];
    return { ...options, sign: signing.sign, run };
  }

  const evmApprove = (token: string) => ({
    token,
    valueWei: "0",
    unlimitedApproveSpender: EVM_PERMIT2,
  });

  it("signs a sponsored EVM approve of a pinned token outside the address book", async () => {
    const p = await paid(EVM, EVM_PERMIT2, PINNED.toLowerCase());

    await expect(p.payer.signTransaction({ to: PINNED }, evmApprove(PINNED))).resolves.toBe(
      "signed",
    );
    expect(p.sign).toHaveBeenCalledOnce();
  });

  it("refuses a sponsored EVM approve of another token, even a registered one", async () => {
    const p = await paid(EVM, EVM_PERMIT2, PINNED, REGISTERED);

    await expect(
      p.payer.signTransaction({ to: REGISTERED }, evmApprove(REGISTERED)),
    ).rejects.toMatchObject({ code: "signed_payload_mismatch" });
    expect(p.sign).not.toHaveBeenCalled();
  });

  const tronApprove = (token: string) => ({
    contractCount: 1,
    contractType: "TriggerSmartContract",
    owner: TRON_PAYER,
    token,
    callValueSun: 0,
    unlimitedApproveSpender: TRON_PERMIT2,
    feeLimitSun: 1_000_000,
  });

  it("refuses a sponsored TRON approve of another token, even a registered one", async () => {
    const p = await paid(TRON, TRON_PERMIT2, TRON_ROUTE, TRON_REGISTERED);

    await expect(
      p.payer.signPermit2Approval({ txID: "ab" }, tronApprove(TRON_REGISTERED)),
    ).rejects.toMatchObject({ code: "signed_payload_mismatch" });
    await expect(
      p.payer.signPermit2Approval({ txID: "ab" }, tronApprove(TRON_ROUTE)),
    ).resolves.toMatchObject({ approval: { token: TRON_ROUTE } });
    expect(p.sign).toHaveBeenCalledOnce();
  });

  it("self-broadcasts a TRON approve only of the token being paid", async () => {
    const p = await paid(TRON, TRON_PERMIT2, TRON_ROUTE, TRON_REGISTERED);
    const request = {
      spender: TRON_PERMIT2,
      requiredAllowance: "1",
      readAllowance: async () => "1",
      onSubmitted: vi.fn(),
      onConfirmed: vi.fn(),
    };

    await expect(p.approver.approve({ ...request, token: TRON_REGISTERED })).rejects.toMatchObject({
      code: "signed_payload_mismatch",
    });
    expect(p.run).not.toHaveBeenCalled();
    await expect(p.approver.approve({ ...request, token: TRON_ROUTE })).resolves.toMatchObject({
      token: TRON_ROUTE,
    });
    expect(p.run).toHaveBeenCalledOnce();
  });
});
