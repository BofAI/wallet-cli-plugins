import { processBroadcastGuard } from "@tron-walletcli/plugin-sdk/testing";
import { HostSigning } from "@tron-walletcli/plugin-sdk/testing";
import { X402Service } from "../../../application/use-cases/x402-service.js";
import { afterEach, expect, it } from "vitest";
import { Wallet } from "ethers";
import { X402PaymentClient } from "./payment-client.js";
import type { SignerResolver } from "@tron-walletcli/plugin-sdk/testing";
import type { NetworkDescriptor, TypedDataPayload } from "@tron-walletcli/plugin-sdk/domain";
import { CoreSigningService } from "@tron-walletcli/plugin-sdk/testing";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/testing";
import { DeadlineExpiredError } from "@tron-walletcli/plugin-sdk/application";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const network = { id: "eip155:8453", family: "evm", chainId: "8453" } as NetworkDescriptor;
const input = { url: "https://example.test/paid", method: "GET", headers: [] };
const challenge = {
  x402Version: 2,
  resource: { url: input.url },
  accepts: [
    {
      scheme: "exact",
      network: network.id,
      amount: "1",
      asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      payTo: "0x1111111111111111111111111111111111111111",
      maxTimeoutSeconds: 300,
      extra: { name: "USD Coin", version: "2", paymentFlow: "authorization" },
    },
  ],
};
const signing = new CoreSigningService({
  get: () => ({ referenceBlockStatus: async () => "held" }),
} as never);

let deadline: CommandDeadline;
afterEach(() => deadline.dispose());

// Real SDK flow on a controlled clock; the second request carries the payment.
function fixture(
  paid: (now: { ms: number }, signal: AbortSignal) => Promise<Response>,
  options: { afterSign?: (now: { ms: number }) => void; challengeBody?: string } = {},
) {
  const now = { ms: 0 };
  deadline = new CommandDeadline(10_000, 0, { now: () => now.ms });
  const wallet = Wallet.createRandom();
  const sent = { paidRequests: 0 };
  const resolver = {
    assertCanSign: () => {},
    resolve: () => ({
      address: wallet.address,
      kind: "software",
      signTypedData: async (payload: TypedDataPayload) => {
        const signature = await wallet.signTypedData(
          payload.domain,
          payload.types,
          payload.message,
        );
        options.afterSign?.(now);
        return { signature, digest: "unused", primaryType: payload.primaryType };
      },
    }),
  } as unknown as SignerResolver;
  let calls = 0;
  const fetcher = async (_request: unknown, init?: RequestInit) => {
    calls++;
    if (calls === 1)
      return new Response(options.challengeBody ?? null, {
        status: 402,
        headers: {
          "payment-required": Buffer.from(JSON.stringify(challenge)).toString("base64"),
        },
      });
    sent.paidRequests++;
    return paid(now, init!.signal!);
  };
  const service = new X402Service(
    new X402PaymentClient(fetcher as typeof fetch),
    new HostSigning(resolver as never, signing),
    {} as never,
    {} as never,
    processBroadcastGuard,
    () => Date.now(),
    undefined,
    undefined,
  );
  const scope = { activeAccount: "test", deadline, emit: () => {}, warn: () => {} } as never;
  return { sent, pay: (out?: string) => service.pay(scope, network, { ...input, out }) };
}

it("pays a header challenge with a large resource body", async () => {
  const { sent, pay } = fixture(async () => new Response("delivered"), {
    challengeBody: "x".repeat((1 << 20) + 1),
  });
  await expect(pay()).resolves.toMatchObject({ delivered: true, response: "delivered" });
  expect(sent.paidRequests).toBe(1);
});

it("preserves the receipt and binary body of a paid HTTP 402", async () => {
  const body = new Uint8Array((1 << 20) + 1).fill(0xff);
  const transaction = "0x" + "a".repeat(64);
  const receipt = { success: true, network: network.id, transaction };
  const { sent, pay } = fixture(
    async () =>
      new Response(body, {
        status: 402,
        headers: {
          "content-type": "application/octet-stream",
          "payment-response": Buffer.from(JSON.stringify(receipt)).toString("base64"),
        },
      }),
  );
  const directory = await mkdtemp(join(tmpdir(), "x402-paid-response-"));
  try {
    const out = join(directory, "resource.bin");
    await expect(pay(out)).resolves.toMatchObject({
      status: 402,
      delivered: false,
      settled: true,
      paymentResponse: receipt,
      output: { path: out, bytes: body.length },
    });
    expect((await readFile(out)).equals(body)).toBe(true);
    expect(sent.paidRequests).toBe(1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("marks a paid request that times out after dispatch as an unknown outcome", async () => {
  const { sent, pay } = fixture((now, signal) => {
    now.ms = 10_000;
    deadline.expired();
    return Promise.reject(signal.reason);
  });
  const error = await pay().catch((e: unknown) => e);
  expect(sent.paidRequests).toBe(1);
  expect(error).toMatchObject({
    code: "timeout",
    details: { paymentStatus: "unknown", outcome: "unknown", retryPayment: false },
  });
});

it("marks an oversized paid response without a receipt as an unknown outcome", async () => {
  const { sent, pay } = fixture(
    async () => new Response("oversized", { headers: { "content-length": String(11 << 20) } }),
  );
  const error = await pay().catch((e: unknown) => e);
  expect(sent.paidRequests).toBe(1);
  expect(error).toMatchObject({
    code: "response_too_large",
    details: { paymentStatus: "unknown", outcome: "unknown", retryPayment: false },
  });
});

it("reports a paid request the deadline refuses before dispatch as not sent", async () => {
  // Signing leaves 1500 ms, below what the submit check admits.
  const { sent, pay } = fixture(async () => new Response("unreachable"), {
    afterSign(now) {
      now.ms = 8_500;
    },
  });
  const error = (await pay().catch((e: unknown) => e)) as { code: string; details: object };
  expect(sent.paidRequests).toBe(0);
  expect(error).toMatchObject({ code: "timeout", details: { paymentStatus: "not_sent" } });
  expect(error).toBeInstanceOf(DeadlineExpiredError);
  expect(error.details).not.toHaveProperty("outcome");
});
