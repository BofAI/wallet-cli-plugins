import { expect, it } from "vitest";
import { agentReceiptText, agentShowText } from "./render.js";
it("renders known metadata fields without terminal controls or unknown fields", () => {
  const rendered = agentShowText({
    agentId: "1",
    metadata: {
      name: "Agent\x1b\x07\r\n",
      description: "First. Second.",
      unknownField: "DO_NOT_RENDER",
    },
  });
  expect(rendered).toContain("Agent");
  expect(rendered).not.toContain("DO_NOT_RENDER");
  expect(rendered).not.toContain("\x1b");
  expect(rendered).not.toContain("\x07");
});

const evm = { net: { id: "eip155:56", family: "evm", nativeSymbol: "BNB" } } as never;
const labels = (text: string) => text.split("\n").map((line) => line.trim().split(/\s{2,}/)[0]);

it("shows the Agent identity rows after the contract and before the TxID of a receipt", () => {
  const rendered = agentReceiptText(
    {
      kind: "contract-send",
      stage: "submitted",
      txId: "0xabc",
      contract: "0xc0",
      identity: { agentId: "9007199254740993", operator: "0x2222", requestedApproval: true },
    },
    evm,
  );
  expect(labels(rendered).slice(1, 5)).toEqual(["Contract", "Agent ID", "Operator", "TxID"]);
  expect(rendered).toContain("9007199254740993");
  expect(rendered).not.toContain("Allowance");
});

it("shows URI and owner results in a fixed order and only when present", () => {
  const rendered = agentReceiptText(
    {
      kind: "contract-send",
      stage: "confirmed",
      txId: "0xabc",
      contract: "0xc0",
      identity: {
        oldURI: "ipfs://old",
        requestedURI: "ipfs://requested",
        newURI: "ipfs://actual",
        oldOwner: "0x1111",
        newOwner: "0x2222",
      },
    },
    evm,
  );
  expect(labels(rendered).slice(1, 7)).toEqual([
    "Contract",
    "Previous URI",
    "Requested URI",
    "Current URI",
    "Previous owner",
    "Current owner",
  ]);
});
