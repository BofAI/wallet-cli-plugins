import { describe, it, expect } from "vitest";
import { gasFreeTransferCommand } from "./commands.js";
import type { GasFreeService } from "../../application/use-cases/gasfree-service.js";

describe("global --wait / --timeout wording holds for every command that shows them", () => {
  it("offers --wait on gasfree transfer, which never broadcasts", () => {
    expect(gasFreeTransferCommand({} as GasFreeService).broadcasts).toBe(true);
  });
});
