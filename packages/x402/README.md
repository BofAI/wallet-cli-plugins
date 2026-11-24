# @bankofai/wallet-cli-x402-plugin

The `x402` command group for [wallet-cli](https://github.com/tronprotocol/wallet-cli), the agent-first command-line wallet for TRON and EVM chains.
Pays x402 endpoints (HTTP 402 Payment Required) from a wallet-cli account, runs a local x402 paywall, and reads the x402 provider catalog.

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
wallet-cli plugin install ./packages/x402
wallet-cli plugin list
```

This package is not on npm yet. Once it is published, it installs by name:

```bash
wallet-cli plugin install @bankofai/wallet-cli-x402-plugin
```

## Commands

| Command | What it does |
|---|---|
| [`x402 pay`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/pay.md) | Request an endpoint and pay an x402 challenge |
| [`x402 serve`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/serve.md) | Run a local x402-protected endpoint |
| [`x402 roundtrip`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/roundtrip.md) | Start a local paywall, pay it, and exit |
| [`x402 provider-list`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/provider-list.md) | List x402 catalog providers |
| [`x402 provider-show`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/provider-show.md) | Show one x402 provider |
| [`x402 endpoint-list`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/endpoint-list.md) | List one x402 provider's endpoints |
| [`x402 update-catalog`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/commands/update-catalog.md) | Refresh the local x402 provider catalog cache |

`wallet-cli x402 <command> --help` shows the options of each command. What the plugin adds to wallet-cli's
JSON output and error codes is in [machine-interface.md](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/x402/docs/machine-interface.md).

## Credentials and settings

None for most payments. An `exact_gasfree` payment needs the GasFree API key and secret, set with
wallet-cli's [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) from stdin:

```bash
printf '%s\n' "$KEY" | wallet-cli config gasfreeApiKey --api-key-stdin
printf '%s\n' "$SECRET" | wallet-cli config gasfreeApiSecret --api-key-stdin
```

The GasFree service of a network comes from the `gasfree` block of that network in wallet-cli's
`config.yaml`; mainnet and Nile have builtin defaults, which a written block replaces whole.

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
