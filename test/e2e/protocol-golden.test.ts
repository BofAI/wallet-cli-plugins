import { expect, it } from "vitest";
import { has } from "./cli.js";
import { TRON1, run, seedWallet } from "./harness.js";

it.skipIf(!has("gasfree"))("root --help lists the gasfree group", () => {
  const r = run(["--help"], { password: null });
  expect(r.status).toBe(0);
  expect(r.stdout).toMatch(/^  gasfree\s/m);
});

it.each(
  (
    [
      ["x402", "pay", "http://127.0.0.1:1/pay"],
      ["x402", "roundtrip", "--pay-to", TRON1],
      ["bai", "recharge", "1"],
    ] as string[][]
  ).filter(([group]) => has(group!)),
)("rejects unused wait flags before payment: %j", (...args) => {
  for (const flag of ["--wait", "--no-wait"]) {
    const wait = run([...args, "--network", "tron", flag, "-o", "json"], { password: null });
    expect(wait.status).toBe(2);
    expect(wait.json?.error.code).toBe("invalid_option");
    expect(wait.json?.error.message).toContain(`does not accept ${flag}: `);
  }
  const removed = run([...args, "--network", "tron", "--wait-timeout", "100", "-o", "json"], {
    password: null,
  });
  expect(removed.json?.error.code).toBe("invalid_option");
  expect(removed.json?.error.message).toBe("unknown option(s): --wait-timeout");
});

it.skipIf(!has("x402"))(
  "reads --body-file - from stdin instead of treating the dash as a positional",
  () => {
    seedWallet();
    const result = run(
      [
        "x402",
        "pay",
        "http://127.0.0.1:1/pay",
        "--network",
        "nile",
        "--body-file",
        "-",
        "--method",
        "POST",
        "-o",
        "json",
      ],
      { password: null, input: "{}" },
    );
    expect(result.json?.error.code).toBe("provider_error");
    expect(result.json?.error.details.paymentStatus).toBe("not_sent");
    expect(result.json?.error.message).not.toContain("body-file");
  },
);

it.skipIf(!has("bai")).each([
  ["0.5", "tron", "invalid_amount"],
  ["1", "nile", "unsupported_network_capability"],
])("validates B.AI recharge input before credentials: %s on %s", (amount, network, code) => {
  seedWallet();
  const result = run(["bai", "recharge", amount, "--network", network, "-o", "json"], {
    password: null,
  });
  expect(result.json?.error.code).toBe(code);
});
