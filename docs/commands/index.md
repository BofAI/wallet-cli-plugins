# GasFree, ERC-8004, x402 and B.AI commands

Installed with the `gasfree`, `erc8004`, `x402` and `bai` plugins. Global options and the machine interface are described in the wallet-cli documentation: [command index](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/index.md) and [machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md). What these plugins add to that contract (their error codes, payment details, pagination and time-limit rules) is in [machine-interface.md](../machine-interface.md).

## Availability

- **TRON only** — every command in the `gasfree` group. Run against an EVM network it fails with **`family_mismatch`** before any node call.
- **Service commands** — `x402` and `bai` talk to HTTP services rather than to a chain node. The ones that pay (`x402 pay` / `roundtrip`, `bai recharge`) use the selected network's family; the catalog, usage, and report commands take no network. `erc8004` runs on both families, but only on networks with an ERC-8004 registry — not `ethereum` or `sepolia`.
- **Not GasFree** — the permission group and expiry flags apply to TRON transaction-building commands, not to GasFree transfers.
- **`--fee-limit <sun>`** — the `erc8004` writes spend energy and take it on TRON.
- **`--expiration`** — on the `erc8004` writes, `--expiration` without `--sign-only` or `--build-only` is `invalid_value` (`invalid --expiration: only valid with --sign-only or --build-only`).

## Commands

| Command | Page |
|---|---|
| `gasfree` (group) | [gasfree/index.md](gasfree/index.md) |
| `gasfree info` | [gasfree/info.md](gasfree/info.md) |
| `gasfree transfer` | [gasfree/transfer.md](gasfree/transfer.md) |
| `gasfree trace` | [gasfree/trace.md](gasfree/trace.md) |
| `x402` (group) | [x402/index.md](x402/index.md) |
| `x402 pay` | [x402/pay.md](x402/pay.md) |
| `x402 serve` | [x402/serve.md](x402/serve.md) |
| `x402 roundtrip` | [x402/roundtrip.md](x402/roundtrip.md) |
| `x402 provider-list` | [x402/provider-list.md](x402/provider-list.md) |
| `x402 provider-show` | [x402/provider-show.md](x402/provider-show.md) |
| `x402 endpoint-list` | [x402/endpoint-list.md](x402/endpoint-list.md) |
| `x402 update-catalog` | [x402/update-catalog.md](x402/update-catalog.md) |
| `bai` (group) | [bai/index.md](bai/index.md) |
| `bai usage-summary` | [bai/usage-summary.md](bai/usage-summary.md) |
| `bai usage-records` | [bai/usage-records.md](bai/usage-records.md) |
| `bai recharge-orders` | [bai/recharge-orders.md](bai/recharge-orders.md) |
| `bai recharge` | [bai/recharge.md](bai/recharge.md) |
| `bai report-recharge` | [bai/report-recharge.md](bai/report-recharge.md) |
| `erc8004` (group) | [erc8004/index.md](erc8004/index.md) |
| `erc8004 show` | [erc8004/show.md](erc8004/show.md) |
| `erc8004 operator-check` | [erc8004/operator-check.md](erc8004/operator-check.md) |
| `erc8004 register` | [erc8004/register.md](erc8004/register.md) |
| `erc8004 update` | [erc8004/update.md](erc8004/update.md) |
| `erc8004 transfer` | [erc8004/transfer.md](erc8004/transfer.md) |
| `erc8004 approve` | [erc8004/approve.md](erc8004/approve.md) |
| `erc8004 add-operator` | [erc8004/add-operator.md](erc8004/add-operator.md) |
| `erc8004 remove-operator` | [erc8004/remove-operator.md](erc8004/remove-operator.md) |
