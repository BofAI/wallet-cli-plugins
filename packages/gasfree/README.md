# @bankofai/wallet-cli-gasfree-plugin

`gasfree` is a plugin for [wallet-cli](https://github.com/tronprotocol/wallet-cli). GasFree is a service (open.gasfree.io) that
puts a signed TRC-20 transfer on chain for you and charges its fee in the transferred token, so no TRX is
needed. The plugin shows an account's GasFree address and fees, submits gas-free transfers, and tracks them.

It needs wallet-cli with plugin support ([Requirements](#requirements)), the `tron` or `nile` network, and
a GasFree API key and secret ([Credentials and settings](#credentials-and-settings)).

## Requirements

- wallet-cli with plugin support and a plugin SDK of version 1.1 or a later 1.x (this package declares
  `sdkVersion` `^1.1.0`). Plugin support is on wallet-cli's `feat/plugin-architecture` branch and not
  yet in a release.
- Node.js 22.23.4+, 24.22.1+ or 26.12.1+.

## Install

From a checkout of [this repository](https://github.com/BofAI/wallet-cli-plugins), which builds against a wallet-cli
checkout as its [README](https://github.com/BofAI/wallet-cli-plugins#requirements) describes:

```bash
npm ci
npm run build
wallet-cli plugin install ./packages/gasfree
wallet-cli plugin list
```

This package is not on npm yet. Once it is published, it installs by name:

```bash
wallet-cli plugin install @bankofai/wallet-cli-gasfree-plugin
```

## Commands

| Command | What it does |
|---|---|
| [`gasfree info`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/gasfree/docs/commands/info.md) | Show GasFree address, activation status, nonce, balances, and fees |
| [`gasfree transfer`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/gasfree/docs/commands/transfer.md) | Sign and submit a TIP-712 GasFree token transfer |
| [`gasfree trace`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/gasfree/docs/commands/trace.md) | Track a GasFree transfer by provider trace id |

`wallet-cli gasfree <command> --help` shows the options of each command. What the plugin adds to wallet-cli's
JSON output and error codes is in [machine-interface.md](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/gasfree/docs/machine-interface.md).

## Credentials and settings

The GasFree API key and secret, set with wallet-cli's [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) from stdin:

```bash
printf '%s\n' "$KEY" | wallet-cli config gasfreeApiKey --api-key-stdin
printf '%s\n' "$SECRET" | wallet-cli config gasfreeApiSecret --api-key-stdin
```

The GasFree service of a network comes from the `gasfree` block of that network in wallet-cli's
`config.yaml`; mainnet and Nile have builtin defaults, which a written block replaces whole.

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
