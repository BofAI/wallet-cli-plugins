# @bankofai/wallet-cli-x402-plugin

`x402` is a plugin for [wallet-cli](https://github.com/tronprotocol/wallet-cli). x402 is a payment protocol over HTTP: an
endpoint answers an unpaid request with HTTP `402 Payment Required` and the payment routes it accepts, the
client signs a payment and repeats the request, and a facilitator service settles the payment on chain. The
plugin pays x402 endpoints from a wallet-cli account, runs a local x402 paywall, and reads the x402
provider catalog.

It needs wallet-cli with plugin support ([Requirements](#requirements)). No credentials, except the GasFree
service keys with `--gasfree-relay gasfree` ([Credentials and settings](#credentials-and-settings)).

## Requirements

- wallet-cli with plugin support and a plugin SDK of version 1.0 or a later 1.x (this package declares
  `sdkVersion` `^1.0.0`). Plugin support is on wallet-cli's `feat/plugin-architecture` branch and not
  yet in a release.
- Node.js 22.23.4 or later in the 22.x line, 24.22.1 or later in the 24.x line, or 26.12.1 or later.

## Install

wallet-cli installs a plugin only by its npm package name. This package is not on npm yet; until it is,
publish it to a private or local npm registry and set `pluginRegistry` to it, as the
[wallet-cli plugins guide](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/guide/plugins.md) describes.

```bash
wallet-cli plugin install @bankofai/wallet-cli-x402-plugin
wallet-cli plugin list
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

None, except when `--gasfree-relay gasfree` (the GasFree Open API) is selected: whatever the scheme, the
command then needs the API key and secret of the GasFree service (open.gasfree.io), also to validate its
options and for a dry run. The default `official` relay and an HTTPS relay URL of your own need none. This
plugin declares the keys itself; set them with wallet-cli's [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) from stdin; the
separate `gasfree` plugin need not be installed:

```bash
printf '%s\n' "$KEY" | wallet-cli config gasfreeApiKey --api-key-stdin
printf '%s\n' "$SECRET" | wallet-cli config gasfreeApiSecret --api-key-stdin
```

For `--gasfree-relay gasfree`, the GasFree service of a network comes from the `gasfree` block of that
network in wallet-cli's `config.yaml`; mainnet and Nile have builtin defaults, which a written block
replaces whole.

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
