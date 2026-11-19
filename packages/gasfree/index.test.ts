import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

const manifest = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

describe("group help states what a command costs", () => {
  it("gasfree help says fees come out of the token, not TRX", () => {
    const text: string = manifest.walletCli.plugin.groups[0].description;
    expect(text).toMatch(/no TRX/i);
    expect(text).toMatch(/activation fee/i);
    expect(text).toMatch(/first transfer/i);
    expect(text).toMatch(/service fee/i);
  });
});
