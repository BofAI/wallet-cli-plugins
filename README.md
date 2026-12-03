# wallet-cli protocol plugins

Plugins for [wallet-cli](https://github.com/tronprotocol/wallet-cli):

| Package                                                    | Plugin                                               | Commands                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------- |
| `packages/gasfree` (`@bankofai/wallet-cli-gasfree-plugin`) | [`gasfree`](packages/gasfree/docs/commands/index.md) | `wallet-cli gasfree ...`: gas-free TRC-20 transfers        |
| `packages/erc8004` (`@bankofai/wallet-cli-erc8004-plugin`) | [`erc8004`](packages/erc8004/docs/commands/index.md) | `wallet-cli erc8004 ...`: ERC-8004 Agent identities        |
| `packages/x402` (`@bankofai/wallet-cli-x402-plugin`)       | [`x402`](packages/x402/docs/commands/index.md)       | `wallet-cli x402 ...`: x402 payments and the provider list |
| `packages/bai` (`@bankofai/wallet-cli-bai-plugin`)         | [`bai`](packages/bai/docs/commands/index.md)         | `wallet-cli bai ...`: B.AI credits, usage and recharge     |

Each package bundles to one `dist/index.mjs` that inlines its dependencies (the x402 and ERC-8004 SDKs,
tronweb, ethers and the others it imports), and nothing from the SDK root, which holds types only. It
imports the four SDK runtime entries
(`@tron-walletcli/plugin-sdk/domain`, `/application`, `/cli`, `/http`) by name, and wallet-cli answers
those imports. `shared/` holds the source more than one package uses: the x402 payment code that x402 and
B.AI run (the paywall, the facilitator client, the payment client and what they use), and the GasFree
network lookup that gasfree, x402 and B.AI use. It is bundled into each package that imports it. A package
imports only the plugin SDK, its npm dependencies, its own directory and `shared/`, so each plugin works
with none of the others installed. x402 and B.AI declare the GasFree credential keys they read for an
`exact_gasfree` payment.

The x402 and B.AI plugins use the Bank of AI TRON SDK and TRON approval sponsorship extension at
2.1.6 with x402 Core and Fetch 2.32.0. EVM payments use the Bank of AI EVM scheme, which provides the
default BSC assets.

## Layout

```
packages/<name>/
  index.ts              exports register(host): builds the services and registers commands, codes
                        and capabilities
  domain/               values and rules, including the plugin's error codes
  application/          use cases, ports and capability predicates
  adapters/inbound/     commands (one Zod schema each) and text formatters
  adapters/outbound/    service clients and SDK wrappers
  docs/commands/        command reference
  docs/machine-interface.md  what the plugin adds to the wallet-cli machine contract
shared/                 source bundled into the packages that use it, in the same layer directories
test/e2e/               end-to-end suite against a wallet-cli build
```

## Requirements

- To build from source, use Node.js 24.22.1 or later in the 24.x line, or 26.12.1 or later.
  The SDK dependencies require these versions.
- A wallet-cli checkout two directories up (`../../wallet-cli`, beside the directory that holds this
  repository) with the plugin SDK built. The plugin SDK is not on npm: this repository
  depends on it as `file:../../wallet-cli/ts/plugin-sdk`, so a build needs that checkout:

  ```bash
  (cd ../../wallet-cli/ts && npm ci && npm run build:plugin-sdk)
  ```

## Build and test

```bash
npm ci
npm run build        # packages/<name>/dist/index.mjs, then stamps the SDK version into package.json
npm run typecheck
npm test             # unit tests, run against the real plugin SDK from its testing entry
npm run depcruise    # import rules (below)
npm run test:e2e     # builds, installs the plugins from a local registry into a temporary home, runs the CLI
```

`@tron-walletcli/plugin-sdk/testing` inlines a second copy of the wallet-cli core, so only tests may use it:

- the unit project in `vitest.config.ts` resolves it under the `wallet-cli-testing` export condition;
- `npm run build` fails when a module of a plugin's import graph imports it
  (`scripts/no-testing-entry.mjs`);
- inside wallet-cli it throws when it is loaded.

`npm run depcruise` checks the imports of `packages/` and `shared/` with `.dependency-cruiser.cjs`. It has
no baseline: any violation fails.

| Rule | What it refuses |
|---|---|
| `sdk-adapters-only` | `tronweb`, `ethers` or a `@bankofai/*` or `@x402/*` SDK imported outside `adapters/outbound/` |
| `erc8004-sdk-only-in-registry-wrapper` | a runtime import of `@bankofai/8004-sdk` outside `packages/erc8004/adapters/outbound/erc8004/sdk-registry.ts` |
| `x402-payment-modules-only-in-payment-client` | an x402 module that signs, sends or settles, outside the shared payment client (`shared/adapters/outbound/x402/payment-client.ts`) |
| `layers-import-only-their-sdk-entries` | a layer importing a plugin SDK entry other than its own: `domain` → `domain`; `application` → `domain`, `application`; `adapters/inbound` → those and `cli`; `adapters/outbound` → those and `http` |
| `roots-import-only-sdk-entries` | a package's `index.ts` importing the SDK `testing` entry |
| `domain-imports-nothing-outward` | `domain/` importing `application/`, `adapters/` or a package's `index.ts` |
| `application-imports-domain-only` | `application/` importing `adapters/` or a package's `index.ts` |
| `inbound-not-outbound`, `outbound-not-inbound` | inbound and outbound adapters importing each other |
| `no-cross-package` | one package importing another, or `shared/` importing a package; shared code lives in `shared/` |
| `no-circular` | circular imports |

The layer and SDK-entry rules apply to each `packages/<name>/` and to `shared/`, and they skip test files;
the SDK placement rules other than the payment rule apply to test files too. Outbound adapters importing `application/` beyond ports and contracts, ports and contracts
staying innermost, and integrations of one package importing each other are checked in review.

`npm run test:e2e` runs the wallet-cli build named by `WALLET_CLI` (default
`../../wallet-cli/ts/dist/index.js`; build it with `npm run build` in `../../wallet-cli/ts`). Each test gets
its own home, copied from a template home the plugins were installed into once:

- project `e2e` installs all four and runs every file in `test/e2e/`;
- project `e2e-<name>` installs only that plugin and runs `test/e2e/<name>*.test.ts` and the shared
  files (`beta-*`, `protocol-*`); a shared test that uses another plugin is skipped there
  (`has(...)` in `test/e2e/cli.ts`).

## Install into wallet-cli

The packaged plugins use the Node.js runtime of wallet-cli. They support Node.js 22.23.4 or later
in the 22.x line, 24.22.1 or later in the 24.x line, or 26.12.1 or later.

Install only the plugins you use; none needs another. wallet-cli installs a plugin only by its npm package
name. The packages are not on npm yet; until they are, publish them to a private or local npm registry and
set `pluginRegistry` to it, as the
[wallet-cli plugins guide](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/guide/plugins.md) describes.

```bash
wallet-cli plugin install @bankofai/wallet-cli-gasfree-plugin
wallet-cli plugin install @bankofai/wallet-cli-erc8004-plugin
wallet-cli plugin install @bankofai/wallet-cli-x402-plugin
wallet-cli plugin install @bankofai/wallet-cli-bai-plugin
wallet-cli plugin list
```

Each package's own README (`packages/<name>/README.md`) lists its commands, credentials and settings.

## Credentials

The plugins declare their credential keys, and wallet-cli reads, stores and masks them. Set a value from
stdin, never on the command line:

```bash
printf '%s\n' "$KEY" | wallet-cli config gasfreeApiKey --api-key-stdin
printf '%s\n' "$SECRET" | wallet-cli config gasfreeApiSecret --api-key-stdin
printf '%s\n' "$KEY" | wallet-cli config baiApiKey --api-key-stdin
```

| Key | Declared by |
|---|---|
| `gasfreeApiKey`, `gasfreeApiSecret` | gasfree, x402, bai |
| `baiApiKey` | bai |

## Network settings

The GasFree service of a network comes from the `gasfree` block of that network in wallet-cli's
`config.yaml`. A written block replaces the builtin defaults (mainnet and Nile) whole; a written `null`
leaves the network without GasFree. The gasfree plugin uses it for its commands; x402 and B.AI use the
same shared lookup for an `exact_gasfree` payment.

```yaml
networks:
  nile:
    gasfree:
      baseUrl: https://open-test.gasfree.io # HTTPS origin
      apiPrefix: /nile
      controllerChainId: "3448148188" # decimal
      verifyingContract: THQGuFzL87ZqhxkgqYEryRAd7gqFqL5rdc
```

## License

MIT. See [LICENSE](LICENSE).
