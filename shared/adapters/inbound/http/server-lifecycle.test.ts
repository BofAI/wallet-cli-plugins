import { expect, it } from "vitest";
import { CommandDeadline } from "@tron-walletcli/plugin-sdk/testing";
import {
  Paywall,
  paywallTerms,
  freshRequestDeadlines,
} from "../../../application/use-cases/x402-paywall.js";
import { X402PaywallHttpServer } from "./paywall-server.js";
import { X402FacilitatorClient } from "../../outbound/x402/facilitator-client.js";
import type { NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { ManagedX402Server } from "./server-lifecycle.js";
import { ProcessLifetime } from "@tron-walletcli/plugin-sdk/testing";

const NILE = { id: "tron:3448148188", family: "tron", chainId: "3448148188" } as NetworkDescriptor;
const SIGNATURE = Buffer.from(JSON.stringify({ x402Version: 2, payload: {} })).toString("base64");

it("keeps a foreground server answering paid requests after its start-up deadline would have expired", async () => {
  const facilitator = new X402FacilitatorClient(async (url) => {
    const path = new URL(String(url)).pathname;
    if (path === "/supported")
      return Response.json({
        kinds: [{ x402Version: 2, scheme: "exact", network: "tron:0xcd8690dc" }],
      });
    if (path === "/verify") return Response.json({ isValid: true });
    return Response.json({
      success: true,
      transaction: "a".repeat(64),
      network: "tron:0xcd8690dc",
    });
  });
  const terms = paywallTerms(
    NILE,
    {
      host: "127.0.0.1",
      port: 0,
      payTo: "TCLBgkbfVkJroVBJVqBEsxtPNQEQMTQCLQ",
      amount: "0.01",
      token: "USDT",
      scheme: "exact",
      facilitatorUrl: "https://fake.invalid",
    },
    facilitator,
  );
  // The test moves this clock, so start-up can take any real time.
  let now = 0;
  const startup = new CommandDeadline(300, 0, { now: () => now });
  const lifetime = new ProcessLifetime(startup);
  const host = new ManagedX402Server(
    new X402PaywallHttpServer({ record: () => {}, diagnostic: () => {} }),
    async () => {
      throw new Error("no daemon here");
    },
    {
      keepAlive: () => lifetime.keepAlive(),
      startDetached: () => {
        throw new Error("no daemon here");
      },
    },
    { child: false, childEnv: () => ({}) },
  );
  const handle = await host.start(
    new Paywall(facilitator, terms, freshRequestDeadlines(0)),
    { host: "127.0.0.1", port: 0, accessLog: "record", daemon: false, persistent: true },
    startup,
  );
  try {
    expect(lifetime.longLived).toBe(true);
    now = 400;
    expect(startup.expired()).toBe(false);
    const response = await fetch(handle.details.payUrl, {
      headers: { "payment-signature": SIGNATURE },
    });
    expect(response.status).toBe(200);
    await response.arrayBuffer();
  } finally {
    await handle.close();
    startup.dispose();
  }
});
