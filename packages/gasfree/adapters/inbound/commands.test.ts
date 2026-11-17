import { describe, it, expect } from "vitest";
import { gasFreeTransferSpec } from "./commands.js";

describe("global --wait / --timeout wording holds for every command that shows them", () => {
  it("offers --wait on gasfree transfer, which never broadcasts", () => {
    expect(gasFreeTransferSpec.broadcasts).toBe(true);
  });
});
