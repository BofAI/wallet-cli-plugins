// Import rules for the four plugins. Run with `npm run depcruise`.
// A layer directory is packages/<name>/ or shared/; index.ts of a package is its composition root.
const UNIT = "^(packages/[^/]+|shared)/";
// Production modules; a test may import what it needs to test its subject.
const TESTS = "(\\.test\\.ts$|/__fixtures__/)";

const SDK_PACKAGES = "(tronweb|ethers)(/|$)|@(bankofai|x402)/";
// An SDK entry, as the bare specifier or the file it resolves to.
const sdkEntry = (entries) =>
  `(^|/)(@tron-walletcli/)?plugin-sdk(/dist)?/(${entries.join("|")})(\\.d\\.ts|\\.mjs|)$`;
const SDK_ANY = "(^|/)(@tron-walletcli/)?plugin-sdk(/|$)";
// The plugin SDK entries each plugin layer may import (architecture rule 9.2).
const LAYER_ENTRIES = {
  domain: ["domain"],
  application: ["domain", "application"],
  "adapters/inbound": ["domain", "application", "cli"],
  "adapters/outbound": ["domain", "application", "http"],
};

// Export-map subpaths of the x402 modules that sign, send, or settle. Each pattern matches the bare
// specifier and the file it resolves to, since depcruise reports whichever it ends up with.
const X402_PAYMENT_MODULES = {
  "(x402-)?core": ["client", "facilitator"],
  "(x402-)?evm": [
    "exact/client",
    "exact/facilitator",
    "exact/v1/client",
    "exact/v1/facilitator",
    "upto/client",
    "upto/facilitator",
    "batch-settlement/client",
    "batch-settlement/server",
    "batch-settlement/facilitator",
    "auth-capture/client",
    "adapters/agent-wallet",
  ],
  // The package root and the extension index re-export the client and facilitator modules.
  "x402-tron-extensions": [
    "index",
    "trc20-approval-resource-sponsoring",
    "trc20-approval-resource-sponsoring/client",
    "trc20-approval-resource-sponsoring/facilitator",
  ],
  "x402-tron": [
    "exact",
    "exact/client",
    "exact/facilitator",
    "upto",
    "upto/client",
    "upto/facilitator",
    "gasfree/client",
    "gasfree/facilitator",
    "batch-settlement/client",
    "batch-settlement/server",
    "batch-settlement/facilitator",
    "transactions",
  ],
};
const X402_PAYMENT_PATTERN = [
  "(x402-)?fetch($|/dist/(esm|cjs)/index\\.(mjs|js|d\\.mts|d\\.ts)$)",
  ...Object.entries(X402_PAYMENT_MODULES).map(
    ([pkg, modules]) =>
      `${pkg}/(dist/(esm|cjs)/|)(${modules.join("|")})(/index|)(\\.(mjs|js|d\\.mts|d\\.ts)|)$`,
  ),
].join("|");

module.exports = {
  forbidden: [
    {
      name: "sdk-adapters-only",
      severity: "error",
      comment:
        "a chain or protocol SDK belongs behind the outbound adapter that owns it; anywhere else it puts a vendor's types in a port or a use case",
      from: { path: UNIT, pathNot: `${UNIT}adapters/outbound/|${TESTS}` },
      // Unanchored: an installed package resolves under node_modules/, an unresolved one keeps its
      // bare specifier, and both must match. Type-only imports count too.
      to: { path: `(^|node_modules/)(${SDK_PACKAGES})` },
    },
    {
      name: "erc8004-sdk-only-in-registry-wrapper",
      severity: "error",
      comment: "the ERC-8004 SDK client can send; only the registry wrapper imports it at runtime",
      from: {
        path: UNIT,
        pathNot: "^packages/erc8004/adapters/outbound/erc8004/sdk-registry\\.ts$",
      },
      to: {
        path: "(^|node_modules/)@bankofai/8004-sdk(/|$)",
        dependencyTypesNot: ["type-only", "type-import"],
      },
    },
    {
      name: "x402-payment-modules-only-in-payment-client",
      severity: "error",
      comment:
        "the x402 modules that sign, send, or settle payments; only the shared payment client imports them",
      from: {
        path: UNIT,
        pathNot: ["^shared/adapters/outbound/x402/payment-client\\.ts$", TESTS],
      },
      to: { path: `(^|node_modules/)@(bankofai|x402)/(${X402_PAYMENT_PATTERN})` },
    },
    ...Object.entries(LAYER_ENTRIES).map(([layer, entries]) => ({
      name: "layers-import-only-their-sdk-entries",
      severity: "error",
      comment: "each plugin layer imports only its plugin SDK entries (architecture rule 9.2)",
      from: { path: `${UNIT}${layer}/`, pathNot: TESTS },
      to: { path: SDK_ANY, pathNot: sdkEntry(entries) },
    })),
    {
      name: "roots-import-only-sdk-entries",
      severity: "error",
      comment:
        "a package's index.ts imports the plugin SDK only through its root and four runtime entries",
      from: { path: `${UNIT}index\\.ts$` },
      to: { path: SDK_ANY, pathNot: sdkEntry(["index", "domain", "application", "cli", "http"]) },
    },
    {
      name: "domain-imports-nothing-outward",
      severity: "error",
      comment: "domain imports only domain (architecture rule 9.2)",
      from: { path: `${UNIT}domain/`, pathNot: TESTS },
      to: { path: `${UNIT}(application/|adapters/|index\\.ts$)` },
    },
    {
      name: "application-imports-domain-only",
      severity: "error",
      comment: "application imports only application and domain (architecture rule 9.2)",
      from: { path: `${UNIT}application/`, pathNot: TESTS },
      to: { path: `${UNIT}(adapters/|index\\.ts$)` },
    },
    {
      name: "inbound-not-outbound",
      severity: "error",
      comment: "inbound and outbound adapters do not import each other (architecture rule 9.2)",
      from: { path: `${UNIT}adapters/inbound/`, pathNot: TESTS },
      to: { path: `${UNIT}(adapters/outbound/|index\\.ts$)` },
    },
    {
      name: "outbound-not-inbound",
      severity: "error",
      comment: "inbound and outbound adapters do not import each other (architecture rule 9.2)",
      from: { path: `${UNIT}adapters/outbound/`, pathNot: TESTS },
      to: { path: `${UNIT}(adapters/inbound/|index\\.ts$)` },
    },
    {
      name: "no-cross-package",
      severity: "error",
      comment:
        "the plugins share code only through shared/, never through each other; shared/ imports no package",
      from: { path: "^(packages/[^/]+|shared)/" },
      to: { path: "^packages/", pathNot: "^$1/" },
    },
    {
      name: "no-circular",
      severity: "error",
      comment: "no circular dependencies",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^packages/[^/]+/dist/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "node", "default"],
      extensions: [".ts", ".mjs", ".js", ".d.ts"],
    },
  },
};
