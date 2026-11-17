import { describe, it, expect } from "vitest";
import gasfree from "./index.js";

describe("group help states what a command costs", () => {
  it("gasfree help says fees come out of the token, not TRX", () => {
    const text = gasfree.groups[0]!.description;
    expect(text).toMatch(/no TRX/i);
    expect(text).toMatch(/activation fee/i);
    expect(text).toMatch(/first transfer/i);
    expect(text).toMatch(/service fee/i);
  });
});
