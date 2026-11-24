# wallet-cli bai

`bai` is a plugin for wallet-cli. B.AI ([b.ai](https://b.ai/)) is an AI model service: one account reaches language, image and video models through chat and an API, and usage is paid from credits that the account tops up. The plugin checks a B.AI account's credits and usage, and recharges it with stablecoins.

It needs a B.AI API key ([The API key](#the-api-key)); a recharge runs on mainnet only. Global options, the JSON envelope, exit codes and the other host rules belong to wallet-cli: see its [command index](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/index.md) and [machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md). What this plugin adds is in [machine-interface.md](../machine-interface.md).

**Service commands** — `bai` talks to HTTP services rather than to a chain node. The one that pays (`bai recharge`) uses the selected network's family; the usage and report commands take no network.

## Synopsis

```
wallet-cli bai COMMAND
```

## Subcommands

| Command | Page | Description |
|---|---|---|
| `bai usage-summary` | [usage-summary.md](usage-summary.md) | Credit balance, current-month spend, and monthly trend |
| `bai usage-records` | [usage-records.md](usage-records.md) | Individual usage records |
| `bai recharge-orders` | [recharge-orders.md](recharge-orders.md) | Recharge orders |
| `bai recharge` | [recharge.md](recharge.md) | Recharge your own or another B.AI account |
| `bai report-recharge` | [report-recharge.md](report-recharge.md) | Report an existing recharge transaction again, without paying |

## The API key

Every command needs your personal B.AI API key. Store it once with [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md), which reads the key from stdin — here from the `$BAI_KEY` environment variable:

```bash
printf '%s\n' "$BAI_KEY" | wallet-cli config baiApiKey --api-key-stdin
```

Storing the key only saves it locally: it needs no network, account or master password, and B.AI is not contacted, so a wrong key is not caught until a `bai` command uses it (`bai_auth_failed`).

Without a stored key every `bai` command stops with `bai_credentials_missing` (exit 2).

## How recharging works

1. Optionally, `bai recharge --dry-run` previews the recharge: it runs the same checks (except the master password), reports whether the paying address still has to be bound (`bindingRequired`), and shows what would be paid, without binding, creating an order or signing.
2. `bai recharge` checks the amount, network, token, recipient and master password, and asks B.AI whether the paying address is bound to your B.AI account. If it is not, the CLI signs B.AI's binding message with that account and binds it. Any failure stops it with no order and no payment. It then creates an order, pays it with an x402 payment from your account, and reports the transaction to B.AI.
3. B.AI confirms and adds the credits: `creditStatus: "credited"`.
4. If B.AI cannot confirm in time, the command still succeeds with `creditStatus: "unconfirmed"` and the transaction hash. **The payment went through — do not recharge again.** Run [`bai report-recharge`](report-recharge.md) with that hash instead.

An **x402 payment** pays over HTTP with the x402 protocol: the client signs a payment authorization and a facilitator service settles it on chain. This plugin makes the payment itself; the separate `x402` plugin need not be installed.

**`exact_gasfree`** (TRON) pays from the account's **GasFree account** instead of its token balance. A GasFree account is the address the GasFree service (open.gasfree.io) derives for each account; its balance pays the price plus a GasFree service fee. This plugin reads that account itself; the separate `gasfree` plugin need not be installed.

## See also

[`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) · [payment details](../machine-interface.md#payment-details)
