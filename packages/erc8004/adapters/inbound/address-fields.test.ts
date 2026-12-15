import { describe, expect, it } from "vitest";
import { z } from "@tron-walletcli/plugin-sdk/cli";
import { addressFamilyFieldsFor } from "./address-fields.js";

const TRON = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf";
const EVM = "0x55d398326f99059fF775485246999027B3197955";

const issues = (value: Record<string, unknown>) => {
  const result = z
    .record(z.string(), z.unknown())
    .superRefine(addressFamilyFieldsFor("tron", "owner"))
    .safeParse(value);
  return result.success ? [] : result.error.issues;
};

describe("addressFamilyFieldsFor", () => {
  it("accepts an address of the family and a missing field", () => {
    expect(issues({ owner: TRON })).toEqual([]);
    expect(issues({})).toEqual([]);
  });

  it("reports family_mismatch for a valid address of the other family", () => {
    expect(issues({ owner: EVM })).toMatchObject([
      {
        path: ["owner"],
        message: "invalid tron address",
        params: { errorCode: "family_mismatch" },
      },
    ]);
  });

  it("reports invalid_address for text that is no address", () => {
    expect(issues({ owner: "nope" })).toMatchObject([
      { path: ["owner"], params: { errorCode: "invalid_address" } },
    ]);
  });
});
