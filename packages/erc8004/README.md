# @bankofai/wallet-cli-erc8004-plugin

`erc8004` is a plugin for [wallet-cli](https://github.com/tronprotocol/wallet-cli). An ERC-8004 Identity Registry is an NFT
contract: each Agent is a token whose id is its Agent ID and whose URI points to a registration document
you host yourself. The plugin shows, registers, updates and transfers Agents, and manages their operators.

It needs wallet-cli with plugin support ([Requirements](#requirements)) and a network where the registry is
deployed: `tron`, `nile`, `shasta`, `bsc`, `bsc-testnet`, `base` or `base-sepolia`. No credentials and no
settings.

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
wallet-cli plugin install ./packages/erc8004
wallet-cli plugin list
```

This package is not on npm yet. Once it is published, it installs by name:

```bash
wallet-cli plugin install @bankofai/wallet-cli-erc8004-plugin
```

## Commands

| Command | What it does |
|---|---|
| [`erc8004 show`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/show.md) | Load one ERC-8004 Agent directly from the Identity Registry |
| [`erc8004 register`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/register.md) | Register an externally hosted Agent URI |
| [`erc8004 update`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/update.md) | Update an Agent registration URI |
| [`erc8004 transfer`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/transfer.md) | Transfer Agent ownership |
| [`erc8004 approve`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/approve.md) | Approve or revoke an operator for one Agent |
| [`erc8004 add-operator`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/add-operator.md) | Give an operator access to all Agents owned by this account |
| [`erc8004 remove-operator`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/remove-operator.md) | Remove an owner-wide Agent operator |
| [`erc8004 operator-check`](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/commands/operator-check.md) | Check an owner-wide Agent operator approval |

`wallet-cli erc8004 <command> --help` shows the options of each command. What the plugin adds to wallet-cli's
JSON output and error codes is in [machine-interface.md](https://github.com/BofAI/wallet-cli-plugins/blob/main/packages/erc8004/docs/machine-interface.md).

## Credentials and settings

No credentials and no settings.

## License

[MIT](https://github.com/BofAI/wallet-cli-plugins/blob/main/LICENSE). The licences of the third-party packages bundled into `dist/index.mjs` are in
`dist/THIRD_PARTY_LICENSES.txt`.
