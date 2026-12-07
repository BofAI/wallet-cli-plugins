import { processBroadcastGuard } from "@tron-walletcli/plugin-sdk/testing";
import { HostSigning } from "@tron-walletcli/plugin-sdk/testing";
import { X402Service } from "../../../application/use-cases/x402-service.js";
import { afterEach, expect, it, vi } from "vitest";
import { Interface, Transaction, Wallet } from "ethers";
import { X402PaymentClient } from "./payment-client.js";
import { evmSignStrategy } from "@tron-walletcli/plugin-sdk/testing";
import type { TypedDataPayload, UnsignedTx } from "@tron-walletcli/plugin-sdk/domain";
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

afterEach(() => vi.unstubAllGlobals());

it.each(["56", "8453"])(
  "signs an ERC20 approval extension with valid gas on EVM chain %s",
  async (chainId) => {
    const wallet = Wallet.createRandom();
    const asset =
      chainId === "8453"
        ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
        : "0x55d398326f99059fF775485246999027B3197955";
    const rpc = vi.fn<typeof fetch>(async (input, init) => {
      const request = new Request(input, init);
      expect(request.url).toBe("https://rpc.example/");
      const body = (await request.json()) as { method: string; id: number };
      const result =
        body.method === "eth_call"
          ? "0x" + "0".repeat(64)
          : body.method === "eth_getTransactionCount"
            ? "0x3"
            : null;
      return Response.json({ jsonrpc: "2.0", id: body.id, result });
    });
    vi.stubGlobal("fetch", rpc);
    const sign = vi.fn((tx: UnsignedTx) => evmSignStrategy.sign(wallet.privateKey, tx));
    const signTypedData = vi.fn((payload: TypedDataPayload) =>
      evmSignStrategy.signTypedData(wallet.privateKey, payload),
    );
    const extension = "erc20ApprovalGasSponsoring";
    const requirement = {
      scheme: "exact",
      network: `eip155:${chainId}`,
      amount: "1000000",
      asset,
      payTo: "0x2222222222222222222222222222222222222222",
      maxTimeoutSeconds: 300,
      extra: { assetTransferMethod: "permit2" },
    };
    const challenge = {
      x402Version: 2,
      resource: { url: "https://payment.example" },
      accepts: [requirement],
      extensions: { [extension]: { info: { version: "1" } } },
    };
    let approval: { signedTransaction: string; spender: string; amount: string } | undefined;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const request = new Request(input, init);
      const header = request.headers.get("payment-signature");
      if (!header)
        return new Response(null, {
          status: 402,
          headers: {
            "payment-required": Buffer.from(JSON.stringify(challenge)).toString("base64"),
          },
        });
      const payload = JSON.parse(Buffer.from(header, "base64").toString());
      approval = payload.extensions[extension].info;
      return new Response("ok");
    });
    const client = new X402Service(
      new X402PaymentClient(fetcher),
      new HostSigning(
        {
          assertCanSign() {},
          resolve: () => ({
            address: wallet.address,
            kind: "software",
            sign,
            signTypedData,
          }),
        } as never as never,
        signing,
      ),
      {} as never,
      {} as never,
      processBroadcastGuard,
      () => Date.now(),
      undefined,
      undefined,
    );
    await expect(
      client.pay(
        { activeAccount: "payer", deadline: new CommandDeadline(0), emit() {} } as never,
        {
          family: "evm",
          chainId,
          id: `eip155:${chainId}`,
          httpEndpoint: "https://rpc.example",
        } as never,
        {
          url: "https://payment.example",
          method: "GET",
          headers: [],
          asset,
          maxRawAmount: "1000000",
        },
      ),
    ).resolves.toMatchObject({ delivered: true });
    expect(sign).toHaveBeenCalledOnce();
    const signedInput = sign.mock.calls[0]![0] as Record<string, unknown>;
    expect(signedInput).not.toHaveProperty("gas");
    const tx = Transaction.from(approval!.signedTransaction);
    expect(tx.gasLimit).toBeGreaterThan(0n);
    expect(tx.gasLimit).toBe(signedInput.gasLimit);
    expect(tx.from).toBe(wallet.address);
    expect(tx.chainId).toBe(BigInt(chainId));
    expect(tx.nonce).toBe(3);
    expect(tx.to).toBe(asset);
    const decoded = new Interface(["function approve(address,uint256)"]).decodeFunctionData(
      "approve",
      tx.data,
    );
    expect(decoded[0]).toBe(approval!.spender);
    expect(decoded[1].toString()).toBe(approval!.amount);
    expect(fetcher).toHaveBeenCalledTimes(2);
  },
);

it("ends a hung EVM RPC read at the command deadline and sends no later read", async () => {
  const wallet = Wallet.createRandom();
  const asset = "0x55d398326f99059fF775485246999027B3197955";
  const methods: string[] = [];
  let release: (() => void) | undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const body = (await new Request(input, init).json()) as { method: string; id: number };
      methods.push(body.method);
      if (methods.length === 1) {
        // The deadline ends while this read hangs.
        setTimeout(() => {
          now = 2_100;
          deadline.expired();
        }, 0);
        await new Promise<void>((resolve) => (release = resolve));
      }
      const result = body.method === "eth_call" ? "0x" + "0".repeat(64) : "0x3";
      return Response.json({ jsonrpc: "2.0", id: body.id, result });
    }),
  );
  const challenge = {
    x402Version: 2,
    resource: { url: "https://payment.example" },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:56",
        amount: "1000000",
        asset,
        payTo: "0x2222222222222222222222222222222222222222",
        maxTimeoutSeconds: 300,
        extra: { assetTransferMethod: "permit2" },
      },
    ],
    extensions: { erc20ApprovalGasSponsoring: { info: { version: "1" } } },
  };
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    if (new Request(input, init).headers.has("payment-signature")) return new Response("ok");
    return new Response(null, {
      status: 402,
      headers: { "payment-required": Buffer.from(JSON.stringify(challenge)).toString("base64") },
    });
  });
  const sign = vi.fn((tx: UnsignedTx) => evmSignStrategy.sign(wallet.privateKey, tx));
  const client = new X402Service(
    new X402PaymentClient(fetcher),
    new HostSigning(
      {
        assertCanSign() {},
        resolve: () => ({
          address: wallet.address,
          kind: "software",
          sign,
          signTypedData: (payload: TypedDataPayload) =>
            evmSignStrategy.signTypedData(wallet.privateKey, payload),
        }),
      } as never as never,
      signing,
    ),
    {} as never,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
    undefined,
    undefined,
  );
  // Just above the submit reserve, so the payment starts; only the test moves this clock.
  let now = 0;
  const deadline = new CommandDeadline(2_100, 0, { now: () => now });
  await expect(
    client.pay(
      { activeAccount: "payer", deadline, emit() {}, warn() {} } as never,
      {
        family: "evm",
        chainId: "56",
        id: "eip155:56",
        httpEndpoint: "https://rpc.example",
      } as never,
      {
        url: "https://payment.example",
        method: "GET",
        headers: [],
        asset,
        maxRawAmount: "1000000",
      },
    ),
  ).rejects.toMatchObject({ code: "timeout", details: { phase: "create_payment" } });
  release?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(methods).toEqual(["eth_call"]);
  expect(sign).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledOnce();
  deadline.dispose();
});

it("approves the token the SDK selects when its default controls skip the first offer", async () => {
  const wallet = Wallet.createRandom();
  const USDT = "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd";
  const USDC = "0x64544969ed7EBf5f083679233325356EbE738930";
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const body = (await new Request(input, init).json()) as { method: string; id: number };
      const result =
        body.method === "eth_call"
          ? "0x" + "0".repeat(64)
          : body.method === "eth_getTransactionCount"
            ? "0x3"
            : null;
      return Response.json({ jsonrpc: "2.0", id: body.id, result });
    }),
  );
  const sign = vi.fn((tx: UnsignedTx) => evmSignStrategy.sign(wallet.privateKey, tx));
  const extension = "erc20ApprovalGasSponsoring";
  const offer = (asset: string) => ({
    scheme: "exact",
    network: "eip155:97",
    amount: "1000000",
    asset,
    payTo: "0x2222222222222222222222222222222222222222",
    maxTimeoutSeconds: 300,
    extra: { assetTransferMethod: "permit2" },
  });
  const challenge = {
    x402Version: 2,
    resource: { url: "https://payment.example" },
    accepts: [offer(USDT), offer(USDC)],
    extensions: { [extension]: { info: { version: "1" } } },
  };
  let approval: { signedTransaction: string } | undefined;
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const header = new Request(input, init).headers.get("payment-signature");
    if (!header)
      return new Response(null, {
        status: 402,
        headers: {
          "payment-required": Buffer.from(JSON.stringify(challenge)).toString("base64"),
        },
      });
    approval = JSON.parse(Buffer.from(header, "base64").toString()).extensions[extension].info;
    return new Response("ok");
  });
  const client = new X402Service(
    new X402PaymentClient(fetcher),
    new HostSigning(
      {
        assertCanSign() {},
        resolve: () => ({
          address: wallet.address,
          kind: "software",
          sign,
          signTypedData: (payload: TypedDataPayload) =>
            evmSignStrategy.signTypedData(wallet.privateKey, payload),
        }),
      } as never,
      signing,
    ),
    {} as never,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
  );
  await expect(
    client.pay(
      { activeAccount: "payer", deadline: new CommandDeadline(0), emit() {}, warn() {} } as never,
      {
        family: "evm",
        chainId: "97",
        id: "eip155:97",
        httpEndpoint: "https://rpc.example",
      } as never,
      { url: "https://payment.example", method: "GET", headers: [] },
    ),
  ).resolves.toMatchObject({ delivered: true, payment: { asset: USDC } });
  expect(sign).toHaveBeenCalledOnce();
  expect(Transaction.from(approval!.signedTransaction).to).toBe(USDC);
});
