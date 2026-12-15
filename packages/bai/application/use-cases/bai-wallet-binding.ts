import { assertSubmitAdmitted, submitDispatchCheck } from "@tron-walletcli/plugin-sdk/application";
import { randomBytes } from "node:crypto";
import type { SigningService, TransactionScope } from "@tron-walletcli/plugin-sdk/application";
import type { BaiRechargeApi } from "../ports/bai-recharge.js";
import { UsageError } from "@tron-walletcli/plugin-sdk/domain";
import type { NetworkDescriptor } from "@tron-walletcli/plugin-sdk/domain";
import { baiChain } from "../../domain/chains.js";

export function requireBaiChain(network: NetworkDescriptor): string {
  const chain = baiChain(network);
  if (chain) return chain;
  throw new UsageError(
    "unsupported_network_capability",
    "B.AI recharge supports TRON, BSC and Base mainnet",
  );
}

// Caller must check live binding status and signing credentials first.
export class BaiWalletBinding {
  constructor(
    private readonly signing: Pick<SigningService, "sign">,
    private readonly now: () => number = Date.now,
    private readonly nonce: () => string = () => randomBytes(16).toString("hex"),
  ) {}

  async bind(
    scope: TransactionScope,
    network: NetworkDescriptor,
    address: string,
    api: Pick<BaiRechargeApi, "bind">,
  ): Promise<void> {
    // B.AI checks the message against its web client's template: the brand name of the origin
    // (chat.bankofai.io: BANK OF AI) and the numeric chain ID; the request body carries the B.AI
    // chain name. Any other title or chain ID is rejected as WalletInvalidSignature.
    const chain = requireBaiChain(network);
    const message =
      "Welcome to BANK OF AI !\nhttps://chat.bankofai.io wants you to confirm wallet binding for recharge:\n" +
      `${address}\n\nChain ID: ${network.chainId}\n` +
      `Expiration Time: ${new Date(this.now() + 5 * 60_000).toISOString()}\nNonce: ${this.nonce()}`;
    scope.emit({
      type: "activity",
      message: "Wallet is not bound; signing the B.AI binding message…",
    });
    const signature = await this.signing.sign(scope, {
      network,
      family: network.family,
      payload: { kind: "message", message },
    });
    scope.emit({ type: "activity", message: "Binding the selected wallet to B.AI…" });
    assertSubmitAdmitted(scope.deadline);
    await api.bind(
      { chain, address, message, signature, version: 2 },
      submitDispatchCheck(scope.deadline),
    );
  }
}
