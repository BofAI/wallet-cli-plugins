import { processBroadcastGuard } from "@tron-walletcli/plugin-sdk/testing";
import { HostSigning } from "@tron-walletcli/plugin-sdk/testing";
import { expect, it, vi } from "vitest";
import { createServer } from "node:net";
import { X402Service } from "../../../application/use-cases/x402-service.js";
import { X402_PLACEHOLDER_RESOURCE_URL } from "../../../application/use-cases/x402-paywall.js";
import type { SignerResolver } from "@tron-walletcli/plugin-sdk/testing";
import type { ProviderCatalogPort } from "../../../application/ports/provider-catalog.js";
import { X402PaymentClient } from "./payment-client.js";
import { X402FacilitatorClient } from "./facilitator-client.js";
import { X402PaywallHttpServer } from "../../inbound/http/paywall-server.js";
import { CoreSigningService } from "@tron-walletcli/plugin-sdk/testing";
import { evmTransactionChainId } from "@tron-walletcli/plugin-sdk/testing";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/testing";

// Node answers the signing entry checks chain identity against.
const signing = new CoreSigningService({
  get: () => ({
    referenceBlockStatus: async () => "held",
    transactionChainId: evmTransactionChainId,
  }),
} as never);

it.each([
  ["eip155:56", "56", "USDT", "10000000000000000000"],
  ["eip155:84532", "84532", "USDC", "10000000"],
  ["eip155:8453", "8453", "USDC", "10000000"],
])(
  "settles %s through the local roundtrip with the installed SDK",
  async (id, chainId, token, raw) => {
    const payer = "0x1111111111111111111111111111111111111111";
    const payTo = "0x2222222222222222222222222222222222222222";
    const transaction = "0x" + "a".repeat(64);
    const signTypedData = vi.fn(async (payload) => ({
      primaryType: payload.primaryType,
      signature: "0x" + "a".repeat(130),
    }));
    const resolver = {
      assertCanSign: vi.fn(),
      resolve: () => ({ address: payer, kind: "software", signTypedData }),
    } as unknown as SignerResolver;
    const facilitator = vi.fn(async (url, init) => {
      expect(String(url)).toMatch(/^https:\/\/facilitator.example\/(verify|settle)$/);
      expect(init.redirect).toBe("error");
      expect(init.headers).not.toHaveProperty("Authorization");
      const body = JSON.parse(init.body);
      expect(body.paymentRequirements).toMatchObject({
        network: id,
        scheme: "exact",
        amount: raw,
        payTo,
      });
      expect(body.paymentPayload).toMatchObject({
        x402Version: 2,
        accepted: body.paymentRequirements,
      });
      return Response.json(
        String(url).endsWith("/verify")
          ? { isValid: true, payer }
          : { success: true, transaction, network: id, payer },
      );
    });
    const service = new X402Service(
      new X402PaymentClient(),
      new HostSigning(resolver as never, signing),
      {} as ProviderCatalogPort,
      {} as never,
      processBroadcastGuard,
      () => Date.now(),
      {
        facilitator: new X402FacilitatorClient(facilitator as typeof fetch),
        host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
      },
      undefined,
    );
    const result = await service.roundtrip(
      { activeAccount: "payer", deadline: new CommandDeadline(0), emit: vi.fn() } as never,
      { id, chainId, family: "evm" } as never,
      {
        host: "127.0.0.1",
        port: 0,
        payTo,
        amount: "10",
        token,
        scheme: "exact",
        facilitatorUrl: "https://facilitator.example",
      },
    );
    expect(new URL(String(result.serve.payUrl)).port).not.toBe("0");
    expect(result.settlement).toEqual({ success: true, transaction, network: id, payer });
    expect(result.pay).not.toHaveProperty("settlement");
    expect(signTypedData).toHaveBeenCalledOnce();
    expect(facilitator).toHaveBeenCalledTimes(2);
    await expect(fetch(String(result.serve.payUrl))).rejects.toThrow();
  },
);

it.each([
  [200, { success: true }, undefined],
  [429, {}, "provider_rate_limited"],
  [500, {}, "provider_error"],
  [
    200,
    { success: false, errorReason: "permit2_allowance_required" },
    "permit2_allowance_required",
  ],
  [200, { success: false, errorReason: "provider_rate_limited" }, "provider_error"],
  [200, { success: false, httpStatus: 429 }, "provider_rate_limited"],
] as const)("reproduces settlement response %s %j", async (status, body, expectedError) => {
  const payer = "0x1111111111111111111111111111111111111111";
  const transaction = "0x" + "a".repeat(64);
  const signTypedData = vi.fn(async (payload) => ({
    primaryType: payload.primaryType,
    signature: "0x" + "a".repeat(130),
  }));
  const resolver = {
    assertCanSign: vi.fn(),
    resolve: () => ({ address: payer, kind: "ledger", signTypedData }),
  } as unknown as SignerResolver;
  const calls: string[] = [];
  const facilitator: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    if (path === "/verify") return Response.json({ isValid: true, payer });
    return Response.json({ transaction, network: "eip155:97", payer, ...body }, { status });
  };
  const service = new X402Service(
    new X402PaymentClient(),
    new HostSigning(resolver as never, signing),
    {} as ProviderCatalogPort,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
    {
      facilitator: new X402FacilitatorClient(facilitator),
      host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
    },
    undefined,
  );
  const pending = service.roundtrip(
    {
      activeAccount: "payer",
      deadline: new CommandDeadline(0),
      emit: vi.fn(),
      warn: vi.fn(),
    } as never,
    { id: "eip155:97", chainId: "97", family: "evm" } as never,
    {
      host: "127.0.0.1",
      port: 0,
      payTo: "0x2222222222222222222222222222222222222222",
      amount: "0.01",
      token: "USDT",
      scheme: "exact",
      facilitatorUrl: "https://facilitator.example",
    },
  );
  if (expectedError)
    await expect(pending).rejects.toMatchObject({
      code: expectedError,
      details: { phase: "settle", retryPayment: false },
    });
  else await expect(pending).resolves.toMatchObject({ pay: { settled: true, delivered: true } });
  expect(signTypedData).toHaveBeenCalledOnce();
  expect(calls).toEqual(["/verify", "/settle"]);
});

it("pins a raw-amount roundtrip to the asset its own paywall serves", async () => {
  const payer = "0x1111111111111111111111111111111111111111";
  const transaction = "0x" + "a".repeat(64);
  const signTypedData = vi.fn(async (payload) => ({
    primaryType: payload.primaryType,
    signature: "0x" + "a".repeat(130),
  }));
  const resolver = {
    assertCanSign: vi.fn(),
    resolve: () => ({ address: payer, kind: "software", signTypedData }),
  } as unknown as SignerResolver;
  const facilitator: typeof fetch = async (url) =>
    Response.json(
      String(url).endsWith("/verify")
        ? { isValid: true, payer }
        : { success: true, transaction, network: "eip155:56", payer },
    );
  const service = new X402Service(
    new X402PaymentClient(),
    new HostSigning(resolver as never, signing),
    {} as ProviderCatalogPort,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
    {
      facilitator: new X402FacilitatorClient(facilitator),
      host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
    },
    undefined,
  );
  // The omitted asset uses the paywall's default token.
  const result = await service.roundtrip(
    { activeAccount: "payer", deadline: new CommandDeadline(0), emit: vi.fn() } as never,
    { id: "eip155:56", chainId: "56", family: "evm" } as never,
    {
      host: "127.0.0.1",
      port: 0,
      payTo: "0x2222222222222222222222222222222222222222",
      rawAmount: "10000000000000000",
      scheme: "exact",
      facilitatorUrl: "https://facilitator.example",
    },
  );
  expect(result.pay).toMatchObject({
    settled: true,
    payment: {
      asset: "0x55d398326f99059fF775485246999027B3197955",
      token: "USDT",
      amount: "0.01",
      rawAmount: "10000000000000000",
    },
  });
  expect(signTypedData).toHaveBeenCalledOnce();
});

it("ends a roundtrip whose settlement hangs at the deadline and closes its listener", async () => {
  const socket = createServer();
  await new Promise<void>((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const port = (socket.address() as { port: number }).port;
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  const payer = "0x1111111111111111111111111111111111111111";
  const signTypedData = vi.fn(async (payload) => ({
    primaryType: payload.primaryType,
    signature: "0x" + "a".repeat(130),
  }));
  // Settlement never answers, even when its request is aborted.
  const facilitator: typeof fetch = async (url) =>
    String(url).endsWith("/verify")
      ? Response.json({ isValid: true, payer })
      : new Promise<Response>(() => {});
  const service = new X402Service(
    new X402PaymentClient(),
    new HostSigning(
      {
        assertCanSign: vi.fn(),
        resolve: () => ({ address: payer, kind: "software", signTypedData }),
      } as never as never,
      signing,
    ),
    {} as ProviderCatalogPort,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
    {
      facilitator: new X402FacilitatorClient(facilitator),
      host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
    },
    undefined,
  );
  const deadline = new CommandDeadline(2500);
  const started = performance.now();
  await expect(
    service.roundtrip(
      { activeAccount: "payer", deadline, emit: vi.fn(), warn: vi.fn() } as never,
      { id: "eip155:56", chainId: "56", family: "evm" } as never,
      {
        host: "127.0.0.1",
        port,
        payTo: "0x2222222222222222222222222222222222222222",
        amount: "0.01",
        token: "USDT",
        scheme: "exact",
        facilitatorUrl: "https://facilitator.example",
      },
    ),
  ).rejects.toMatchObject({ code: "timeout" });
  expect(performance.now() - started).toBeLessThan(4000);
  await expect(fetch(`http://127.0.0.1:${port}/health`)).rejects.toThrow();
  deadline.dispose();
});

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
it.each(
  (["verify", "settle"] as const).flatMap((phase) =>
    (
      [
        [429, "17", 17],
        [429, new Date(NOW + 30_000).toUTCString(), 30],
        [429, new Date(NOW - 30_000).toUTCString(), 0],
        [429, "Tue, 07 Dec 2026 12:00:30 GMT", undefined],
        [503, "17", undefined],
      ] as const
    ).map(([status, header, seconds]) => [phase, status, header, seconds] as const),
  ),
)(
  "relays a facilitator %s HTTP %s Retry-After %j to the payer",
  async (phase, status, header, seconds) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    try {
      const payer = "0x1111111111111111111111111111111111111111";
      const resolver = {
        assertCanSign: vi.fn(),
        resolve: () => ({
          address: payer,
          kind: "software",
          signTypedData: async (payload: { primaryType: string }) => ({
            primaryType: payload.primaryType,
            signature: "0x" + "a".repeat(130),
          }),
        }),
      } as unknown as SignerResolver;
      const facilitator: typeof fetch = async (url) => {
        const path = new URL(String(url)).pathname;
        if (path === `/${phase}`)
          return Response.json({}, { status, headers: { "retry-after": header } });
        return Response.json({ isValid: true, payer });
      };
      const service = new X402Service(
        new X402PaymentClient(),
        new HostSigning(resolver as never, signing),
        {} as ProviderCatalogPort,
        {} as never,
        processBroadcastGuard,
        () => Date.now(),
        {
          facilitator: new X402FacilitatorClient(facilitator),
          host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
        },
        undefined,
      );
      const error = await service
        .roundtrip(
          {
            activeAccount: "payer",
            deadline: new CommandDeadline(0),
            emit: vi.fn(),
            warn: vi.fn(),
          } as never,
          { id: "eip155:97", chainId: "97", family: "evm" } as never,
          {
            host: "127.0.0.1",
            port: 0,
            payTo: "0x2222222222222222222222222222222222222222",
            amount: "0.01",
            token: "USDT",
            scheme: "exact",
            facilitatorUrl: "https://facilitator.example",
          },
        )
        .catch((error: unknown) => error);
      expect(error).toMatchObject({
        code: status === 429 ? "provider_rate_limited" : "provider_error",
        details: { phase, httpStatus: status, retryPayment: false },
      });
      if (seconds === undefined)
        expect((error as { details: object }).details).not.toHaveProperty("retryAfterSeconds");
      else
        expect((error as { details: object }).details).toHaveProperty("retryAfterSeconds", seconds);
    } finally {
      vi.useRealTimers();
    }
  },
);

it.each([
  [200, undefined],
  [403, "The facilitator refused verification (HTTP 403)"],
] as const)(
  "pays the local listener against the official facilitator without --resource-url (verify %s)",
  async (verifyStatus, hint) => {
    const payer = "0x1111111111111111111111111111111111111111";
    const payTo = "0x2222222222222222222222222222222222222222";
    const transaction = "0x" + "a".repeat(64);
    const signTypedData = vi.fn(async (payload) => ({
      primaryType: payload.primaryType,
      signature: "0x" + "a".repeat(130),
    }));
    const resolver = {
      assertCanSign: vi.fn(),
      resolve: () => ({ address: payer, kind: "software", signTypedData }),
    } as unknown as SignerResolver;
    const advertised: unknown[] = [];
    const facilitator = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toMatch(/^https:\/\/facilitator\.bankofai\.io\/(verify|settle)$/);
      advertised.push(JSON.parse(String(init?.body)).paymentPayload.resource.url);
      if (String(url).endsWith("/verify"))
        return verifyStatus === 403
          ? new Response("<html>403 Forbidden</html>", {
              status: 403,
              headers: { "content-type": "text/html" },
            })
          : Response.json({ isValid: true, payer });
      return Response.json({ success: true, transaction, network: "eip155:56", payer });
    });
    const service = new X402Service(
      new X402PaymentClient(),
      new HostSigning(resolver as never, signing),
      {} as ProviderCatalogPort,
      {} as never,
      processBroadcastGuard,
      () => Date.now(),
      {
        facilitator: new X402FacilitatorClient(facilitator as typeof fetch),
        host: new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
      },
      undefined,
    );
    const result = service.roundtrip(
      { activeAccount: "payer", deadline: new CommandDeadline(0), emit: vi.fn() } as never,
      { id: "eip155:56", chainId: "56", family: "evm" } as never,
      {
        host: "127.0.0.1",
        port: 0,
        payTo,
        amount: "10",
        token: "USDT",
        scheme: "exact",
        facilitatorUrl: "https://facilitator.bankofai.io",
      },
      { requireOfficialResource: true },
    );
    if (hint === undefined) {
      const done = await result;
      expect(done.serve.resourceUrl).toBe(X402_PLACEHOLDER_RESOURCE_URL);
      expect(done.settlement).toMatchObject({ success: true, transaction });
    } else {
      await expect(result).rejects.toMatchObject({
        code: "provider_error",
        message: expect.stringContaining(hint),
        details: expect.objectContaining({
          phase: "verify",
          paymentStatus: "unknown",
          httpStatus: 403,
        }),
      });
    }
    expect(advertised.length).toBeGreaterThan(0);
    expect(advertised.every((url) => url === X402_PLACEHOLDER_RESOURCE_URL)).toBe(true);
  },
);
