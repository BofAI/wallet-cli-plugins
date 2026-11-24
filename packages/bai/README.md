# @bankofai/wallet-cli-bai-plugin

`bai` is a plugin for [wallet-cli](https://github.com/tronprotocol/wallet-cli). B.AI ([b.ai](https://b.ai/)) is an AI
model service: one account reaches language, image and video models through chat and an API, and usage
is paid from credits that the account tops up. The plugin shows a B.AI account's credits, usage records and recharge orders, and
recharges the account with stablecoins through an x402 payment, which it makes itself: the separate `x402`
plugin need not be installed.

It needs wallet-cli with plugin support ([Requirements](#requirements)) and a B.AI API key
([Credentials and settings](#credentials-and-settings)); a recharge runs on mainnet only.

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
wallet-cli plugin install ./packages/bai
wallet-cli plugin list
```

This package is not on npm yet. Once it is published, it installs by name:

```bash
wallet-cli plugin install @bankofai/wallet-cli-bai-plugin
```

## Commands

| Command | What it does |
|---|---|
| [`bai recharge`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/commands/recharge.md) | Recharge your own or another B.AI account |
| [`bai report-recharge`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/commands/report-recharge.md) | Report an existing recharge transaction without paying again |
| [`bai usage-summary`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/commands/usage-summary.md) | Show B.AI usage summary |
| [`bai usage-records`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/commands/usage-records.md) | List individual B.AI usage records |
| [`bai recharge-orders`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/commands/recharge-orders.md) | List B.AI recharge orders |

`wallet-cli bai <command> --help` shows the options of each command. What the plugin adds to wallet-cli's
JSON output and error codes is in [machine-interface.md](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/bai/docs/machine-interface.md).

## Credentials and settings

Your B.AI API key, set with wallet-cli's [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) from stdin:

```bash
printf '%s\n' "$BAI_KEY" | wallet-cli config baiApiKey --api-key-stdin
```

When `--gasfree-relay gasfree` (the GasFree Open API) is selected, a recharge also needs the API key and
secret of the GasFree service (`gasfreeApiKey`, `gasfreeApiSecret`, set the same way), whatever the scheme,
also to validate its options and for a dry run. The default `official` relay and an HTTPS relay URL of your
own need none. This plugin declares the keys itself; the separate `gasfree` plugin need not be
installed. The GasFree service of a network then comes from the `gasfree` block of that
network in wallet-cli's `config.yaml`; mainnet and Nile have builtin defaults, which a written block
replaces whole.

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
