import type { z } from "@tron-walletcli/plugin-sdk/cli";
import { addressCodec, type ChainFamily } from "@tron-walletcli/plugin-sdk/domain";

// Reports family_mismatch for valid addresses from another family.
export function addressFamilyFieldsFor(
  family: ChainFamily,
  ...names: string[]
): (value: Record<string, unknown>, ctx: z.RefinementCtx) => void {
  const other: ChainFamily = family === "evm" ? "tron" : "evm";
  return (value, ctx) => {
    for (const name of names) {
      const candidate = value[name];
      if (typeof candidate === "string" && !addressCodec(family).validate(candidate)) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: `invalid ${family} address`,
          params: {
            errorCode: addressCodec(other).validate(candidate)
              ? "family_mismatch"
              : "invalid_address",
          },
        });
      }
    }
  };
}
