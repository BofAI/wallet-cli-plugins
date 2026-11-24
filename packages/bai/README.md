# @bankofai/wallet-cli-bai-plugin

The `bai` command group for [wallet-cli](https://github.com/tronprotocol/wallet-cli), the agent-first command-line wallet for TRON and EVM chains.
B.AI account credits, usage records and recharge orders, and recharges paid through x402.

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

A recharge paid with `exact_gasfree` also needs the GasFree API key and secret (`gasfreeApiKey`,
`gasfreeApiSecret`, set the same way).

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
