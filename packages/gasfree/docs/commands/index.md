# wallet-cli gasfree

`gasfree` is a plugin for wallet-cli that makes gas-free token transfers through the GasFree service.

`gasfree` moves tokens without holding any TRX: you sign a transfer with TIP-712 structured-data signing (TRON's EIP-712 analogue) and the GasFree service ([open.gasfree.io](https://open.gasfree.io)) puts it on-chain for you. The fee is charged in the transferred token itself — a per-transfer service fee, plus a one-time activation fee on your first transfer — so **no TRX is needed**.

It needs a GasFree API key and secret, set as the [README](../../README.md#credentials-and-settings) shows. Global options, the JSON envelope, exit codes and the other host rules belong to wallet-cli: see its [command index](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/index.md) and [machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md). What this plugin adds is in [machine-interface.md](../machine-interface.md).

> **TRON only.** Every command in this group implements a TRON protocol feature with no EVM counterpart; on an EVM network they fail with `family_mismatch` before any node call. They run on `tron` and `nile`; on Shasta they fail with `unsupported_network_capability`.

## Synopsis

```
wallet-cli gasfree COMMAND
```

## Subcommands

| Command | Page | Description |
|---|---|---|
| `gasfree info` | [info.md](info.md) | Your GasFree address, activation status, nonce, and fee schedule |
| `gasfree transfer` | [transfer.md](transfer.md) | Sign a gas-free transfer and submit it to the provider |
| `gasfree trace` | [trace.md](trace.md) | Track a submitted transfer by its trace id |

## How it works

- Each account has a **deterministically-derived GasFree address**. Assets are received and paid from that address — to receive USDT gas-free, give the sender your GasFree address (`gasfree info`).
- On your **first** transfer, the provider activates the GasFree address on-chain and charges a one-time activation fee, on top of the per-transfer service fee. Both are deducted in the token.
- Signatures are ordered by a per-address **nonce** to prevent replay.
- Requires provider **API credentials** — set `gasfreeApiKey` / `gasfreeApiSecret` with [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md). `--network` selects the service environment (mainnet / testnet).
- **Not GasFree** — the permission group and expiry flags apply to TRON transaction-building commands, not to GasFree transfers.

Compared with [`tx send`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/tx/send.md): `tx send` broadcasts on-chain, spending bandwidth/energy or burning TRX; `gasfree transfer` goes through the provider's API — zero TRX, but a token-denominated fee per transfer. When you have TRX or energy, `tx send` is usually cheaper; `gasfree` is for the "no TRX at all" case.

## See also

[`gasfree info`](info.md) · [`gasfree transfer`](transfer.md) · [`gasfree trace`](trace.md) · [`config`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/config.md) · [`tx send`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/commands/tx/send.md)
