import { describe, expect, it } from "vitest";
import {
  isPaymentDecimals,
  paymentBaseUnits,
  paymentRawAmount,
  paymentValidity,
  X402_DEFAULT_VALIDITY_SECONDS,
} from "./payment-terms.js";

describe("x402 payment terms", () => {
  it("converts whole tokens without floating point loss", () => {
    expect(paymentBaseUnits("1.000001", 6, "--amount")).toBe("1000001");
    expect(() => paymentBaseUnits("0.0000001", 6, "--amount")).toThrow(/at most 6/);
  });

  it.each(["0", "1e3", (1n << 256n).toString()])("refuses whole amount %s", (amount) => {
    expect(() => paymentBaseUnits(amount, 6, "--amount")).toThrow(
      expect.objectContaining({
        code: "invalid_amount",
        message: expect.stringMatching(/^--amount /),
      }),
    );
  });

  it.each(["0", "01x", (1n << 256n).toString(), "1".repeat(79)])("refuses raw amount %s", (raw) => {
    expect(() => paymentRawAmount(raw, "--raw-amount")).toThrow(
      expect.objectContaining({ code: "invalid_amount" }),
    );
  });

  it("accepts the largest uint256", () => {
    const max = ((1n << 256n) - 1n).toString();
    expect(paymentRawAmount(max, "--raw-amount")).toBe(max);
  });

  it("defaults the validity and bounds it", () => {
    expect(paymentValidity(undefined, "--valid-for-seconds")).toBe(X402_DEFAULT_VALIDITY_SECONDS);
    expect(paymentValidity(86_400, "--valid-for-seconds")).toBe(86_400);
    for (const seconds of [0, 86_401, 1.5])
      expect(() => paymentValidity(seconds, "--valid-for-seconds")).toThrow(
        expect.objectContaining({
          code: "invalid_value",
          message: "--valid-for-seconds must be from 1 to 86400",
        }),
      );
  });

  it("bounds explicit precision to 0..18", () => {
    expect([0, 18].map(isPaymentDecimals)).toEqual([true, true]);
    expect([-1, 19, 1.5].map(isPaymentDecimals)).toEqual([false, false, false]);
  });
});
