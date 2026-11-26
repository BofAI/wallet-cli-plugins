# Machine interface: GasFree

The envelope, exit codes, global options, time limit, `--wait` / `--no-wait`, dry run and unknown-outcome rules are those of [wallet-cli's machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md); this page covers only what is specific to this plugin. Each command's fields are on its [reference page](commands/index.md).

For discovery and `meta.plugin` attribution, including plugins that cannot load and failures before command resolution, see [wallet-cli's plugin contract](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#plugins).

## Time limit

The [time limit](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#time-limit---timeout) (`--timeout`) covers this plugin as written there, with this addition:

- GasFree reports an interrupted submission as described in [Out of time after a submission](#out-of-time-after-a-submission).

## Error codes

The codes below are published in `errorCodes` when this plugin loads successfully. Branch on the exit code first, as for every code.

Codes at exit **2** (usage — fix the call):

| Code | Meaning |
|---|---|
| `unsupported_token` | The selected provider or command does not support that token |
| `gasfree_credentials_missing` | GasFree credentials are not configured (set them with `config <key> --api-key-stdin`) |

Codes at exit **1** (execution — runtime failure):

| Code | Meaning |
|---|---|
| `gasfree_auth_failed` / `gasfree_rejected` | The GasFree service rejected the credentials (HTTP 401/403), or refused the transfer (any other 4xx except 404 and 429) |
| `gasfree_integrity` | A GasFree receipt or polled record does not match the signed authorization; see [Out of time after a submission](#out-of-time-after-a-submission) |

wallet-cli codes this plugin raises with a meaning of its own:

| Code | Meaning in this plugin |
|---|---|
| `provider_error` | Also a malformed GasFree payload, a failed GasFree request, or a 5xx status from GasFree. GasFree's other statuses have their own codes: 401/403 `gasfree_auth_failed`, 404 `not_found`, 429 `provider_rate_limited`, any other 4xx `gasfree_rejected` |
| `provider_rate_limited` | Also HTTP 429 from GasFree |
| `not_found` | Also a GasFree resource that does not exist |

## Unknown outcome

[`error.details.outcome: "unknown"`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#unknown-outcome-errordetailsoutcome) also appears on `gasfree transfer` (including a `gasfree_integrity` failure after the submission). When there is no `txId`, reconcile with the command's own evidence: the GasFree `nonce` or `traceId`.

## Out of time after a submission

This command does not submit a chain transaction of its own, so a deadline that ends after its submission is reported this way:

| Command | Result |
|---|---|
| `gasfree transfer` | The provider accepted the transfer but the time limit ended the wait for its outcome: exit `0`, the submitted receipt with its `traceId`, and a warning. The reply to the submission was lost: `timeout` or `provider_error` with `paymentStatus: "unknown"`, `outcome: "unknown"`, `retryPayment: false`, and `network`, `serviceProvider`, `owner`, `from` (the GasFree address), `to`, `token`, `tokenAddress`, `amount`, `authorizedMaxFee`, `nonce`, `deadline` (the authorization's expiry, unix seconds), and `permitDigest` in `error.details`. No `traceId` is known and the signature is not included. The CLI does not look the transfer up afterwards: compare the `nonce` that [`gasfree info`](commands/info.md) reports with `details.nonce` before you transfer again. A receipt or polled record that does not match the signed authorization fails with `gasfree_integrity`, `traceId` and `outcome: "unknown"`; check it with [`gasfree trace`](commands/trace.md) before you transfer again |

## Script safety

The rules of [Script safety](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#script-safety-never-mistake-submitted-for-confirmed) hold, with these additions:

- **`gasfree transfer`** waits for its outcome by default, like a broadcast command, but polls the GasFree trace instead of the chain, with its own rules: it retries a poll that could not reach the service, got a 5xx status, or timed out; any other failed poll ends the wait, and the command returns the submitted receipt with a plain-text warning that names the error code and the `gasfree trace` command to follow it with. A trace that does not match the signed authorization, changes its id, or moves back to an earlier state fails with `gasfree_integrity`, `traceId`, and `outcome: "unknown"`.
- **GasFree transfers are the exception to `tx status`.** `gasfree transfer` submits to a provider, not directly to a node: the submitted receipt carries a `traceId` (not a `txId`), and progress follows the provider's states — `WAITING` → `INPROGRESS` → `CONFIRMING` → `SUCCEED` / `FAILED`. The command follows these states by default; after `--no-wait`, follow them with [`gasfree trace <traceId>`](commands/trace.md) rather than `tx status`; a `txId` appears only once the provider puts it on-chain.
