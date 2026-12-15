import { afterEach, describe, expect, it, vi } from "vitest";
import { requestDispatchCheck } from "@tron-walletcli/plugin-sdk/application";
import { baseUnitAmount } from "@tron-walletcli/plugin-sdk/domain";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/testing";
import { X402FacilitatorClient } from "./facilitator-client.js";

const CHECK = requestDispatchCheck(new CommandDeadline(0));

async function offerAnswering(response: () => Response) {
  return new X402FacilitatorClient(async () => response()).offer(
    {
      network: { id: "eip155:8453", family: "evm", chainId: "8453" },
      scheme: "exact",
      asset: `0x${"1".repeat(40)}`,
      rawAmount: "1",
      payTo: `0x${"2".repeat(40)}`,
      validForSeconds: 60,
      facilitatorUrl: "https://facilitator.example",
    } as never,
    CHECK,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ["728126428", "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"],
  ["3448148188", "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf"],
  ["2494104990", "TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs"],
])("advertises Permit2 for exact USDT on tron:%s", async (chainId, asset) => {
  const network = `tron:${chainId}`;
  const facilitator = new X402FacilitatorClient(async () =>
    Response.json({ kinds: [{ x402Version: 2, scheme: "exact", network }] }),
  );
  const offer = await facilitator.offer(
    {
      network: { id: network, family: "tron", chainId, nativeSymbol: "TRX", capabilities: [] },
      scheme: "exact",
      asset,
      rawAmount: baseUnitAmount("1"),
      payTo: "TCLBgkbfVkJroVBJVqBEsxtPNQEQMTQCLQ",
      validForSeconds: 60,
      facilitatorUrl: "https://facilitator.example",
    },
    CHECK,
  );

  expect(offer.requirement.extra).toEqual({ assetTransferMethod: "permit2" });
});

describe.each(["verify", "settle"] as const)("facilitator %s rate limit", (phase) => {
  it.each([
    ["12", 12],
    ["Mon, 02 Nov 2026 00:00:30 GMT", 30],
  ])("keeps the Retry-After hint %j", async (header, seconds) => {
    vi.useFakeTimers({ now: Date.parse("2026-11-02T00:00:00Z"), toFake: ["Date"] });
    const offer = await offerAnswering(
      () => new Response("{}", { status: 429, headers: { "retry-after": header } }),
    );
    const signature = Buffer.from(
      JSON.stringify({ x402Version: 2, payload: {}, accepted: offer.requirement }),
    ).toString("base64");

    const result = await offer[phase](signature, CHECK);

    expect(result.accepted).toBe(false);
    if (result.accepted) return;
    expect(result.error.code).toBe("provider_rate_limited");
    expect(result.error.details).toMatchObject({
      phase,
      paymentStatus: "unknown",
      outcome: "unknown",
      retryPayment: false,
      httpStatus: 429,
      retryAfterSeconds: seconds,
    });
  });
});

it("does not take a Retry-After hint from a settlement body", async () => {
  const offer = await offerAnswering(() =>
    Response.json({ success: false, httpStatus: 429, retryAfterSeconds: 99 }),
  );
  const signature = Buffer.from(
    JSON.stringify({ x402Version: 2, payload: {}, accepted: offer.requirement }),
  ).toString("base64");

  const result = await offer.settle(signature, CHECK);

  expect(result.accepted).toBe(false);
  if (result.accepted) return;
  expect(result.error.code).toBe("provider_rate_limited");
  expect(result.error.details).not.toHaveProperty("retryAfterSeconds");
});
