# Machine interface: x402

The envelope, exit codes, global options, time limit, `--wait` / `--no-wait`, dry run and unknown-outcome rules are those of [wallet-cli's machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md); this page covers only what is specific to this plugin. Each command's fields are on its [reference page](commands/index.md).

For discovery and `meta.plugin` attribution, including plugins that cannot load and failures before command resolution, see [wallet-cli's plugin contract](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#plugins).

## Progress on stderr

Long-running `x402` commands report progress on stderr: `⏳ …` lines in text mode, and one `{"type":"activity","message":"…"}` line per step in JSON mode. They are informational — ignore them or show them to a user, but never parse them for the outcome.

## Time limit

The [time limit](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#time-limit---timeout) (`--timeout`) covers this plugin as written there, with these additions:

- x402 reports an interrupted submission as described in [Out of time after a submission](#out-of-time-after-a-submission).
- `x402 serve` applies the limit to start-up only; each request then has the limit of its own `--request-timeout` option; see [`x402 serve`](commands/serve.md).

## Discovery

`x402 serve` carries `support`: on a network with no registered default token it is `needs-inputs`, and the command needs `--token`, or `--asset` with `--decimals`.

## Pagination

`x402 provider-list` reports its window in [`meta.pagination`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#pagination).

## Error codes

The codes below are published in `errorCodes` when this plugin loads successfully. Branch on the exit code first, as for every code.

Codes at exit **2** (usage — fix the call):

| Code | Meaning |
|---|---|
| `gasfree_credentials_missing` | GasFree credentials are not configured (set them with `config <key> --api-key-stdin`) |

Codes at exit **1** (execution — runtime failure):

| Code | Meaning |
|---|---|
| `amount_exceeds_limit` / `no_matching_requirement` | `x402 pay`, with or without `--dry-run`: the price is above `--max-amount` / `--max-raw-amount`, or no payment route offered by the endpoint matches the selected network, `--token`, `--asset`, or `--scheme`. Raised before signing (`details.paymentStatus: "not_sent"`) |
| `gasfree_insufficient_balance` / `gasfree_not_activated` / `gasfree_asset_unsupported` | An `exact_gasfree` x402 payment: the GasFree account cannot cover payment plus maximum fee, is not activated, or does not hold the selected token contract (check the network, token and `--gasfree-relay`). Raised before anything is sent (`details.paymentStatus: "not_sent"`) |
| `permit2_allowance_required` / `approval_reset_required` | An x402 payment needs a token allowance first, or the token needs its allowance reset to zero before a new one |
| `fee_cap_exceeded` / `payer_mismatch` | An x402 authorization is refused before signing: the GasFree fee is above the cap, or the payload names another payer |
| `invalid_settlement` / `invalid_x402_response` | A paid response carried an invalid settlement receipt, or an x402 response could not be decoded |
| `provider_not_found` / `catalog_schema_unsupported` | `x402 provider-show` / `endpoint-list`: no provider by that name; or the downloaded catalog uses a version this build cannot read |
| `port_in_use` | `x402 serve` / `roundtrip`: the requested local port is taken. `x402 serve --daemon` reports a background server that failed to start, including on a taken port, as `provider_error` with `error.details.logFile` |

wallet-cli codes this plugin raises with a meaning of its own:

| Code | Meaning in this plugin |
|---|---|
| `provider_rate_limited` | Also HTTP 429 from an x402 facilitator, a GasFree relay or endpoint, or the x402 provider catalog. An x402 error adds the [payment details](#payment-details) — a 429 during settlement is `paymentStatus: "unknown"` |
| `provider_error` | Also HTTP 403 from an x402 facilitator at `verify` (`details.phase: "verify"`, `details.httpStatus: 403`). The message adds that the facilitator refused verification, and that a paywall advertising a loopback or private resource URL can cause this |
| `signed_payload_mismatch` | An x402 authorization whose signature covers a different struct than requested |

## Unknown outcome

[`error.details.outcome: "unknown"`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#unknown-outcome-errordetailsoutcome) also appears on an x402 payment whose `paymentStatus` is `unknown`. When there is no `txId`, reconcile with the command's own evidence: `candidateTxHash`.

## Payment details

A failed payment carries extra fields in `error.details` so a script can tell whether money may have moved:

| Field | Meaning |
|---|---|
| `phase` | Where it failed: `request`, `challenge`, `create_payment`, `sign`, `payment_request`, `verify`, or `settle` |
| `httpStatus` | HTTP status of the failed request, when there was one |
| `paymentStatus` | `not_sent` — nothing was sent; `unknown` — the outcome cannot be established, so reconcile before paying again (the error also carries [`outcome: "unknown"`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#unknown-outcome-errordetailsoutcome)); `settled` — a settlement receipt arrived but the paid resource could not be delivered |
| `settled` / `delivered` | Whether the payment settled and the resource arrived |
| `retryPayment` | `false` means do **not** pay again to recover. It overrides the code's generic `retry` value |
| `candidateTxHash` / `candidateNetwork` | A transaction that may be the payment. Evidence for reconciliation, not proof of payment |
| `approval` | TRON: the one-time Permit2 approve that was signed before the failure — `{txId, token, spender, allowance, feeLimitSun, status}` with `status` `confirmed` (mined before the payment was signed) or `exported` (signed into the payment package for the endpoint to sponsor). When the approve fails after it was sent and before it confirmed, `error.details.txId` carries its transaction ID instead, with `outcome: "unknown"` unless the approve is known to have failed on chain (`execution_reverted`): an unconfirmed approve may still land. It is not the payment; do not report it as one. Only `status: "confirmed"` means the allowance exists on chain; `exported` is a signature only. A `paymentStatus: "not_sent"` beside it means the payment package, with any exported approval in it, did not leave in a paid request |

**Treat `paymentStatus: "unknown"` as possibly paid.** A payment whose request was never sent, even after it was signed, reports `not_sent`; once the paid request is sent, an error without a settlement receipt reports `unknown`.

## Out of time after a submission

These commands do not submit a chain transaction of their own, so a deadline that ends after their submission is reported this way:

| Command | Result |
|---|---|
| `x402 pay`, `x402 roundtrip` | No paid request is sent with less than 2000 ms left (`timeout`, `phase: "payment_request"`, `paymentStatus: "not_sent"`, `retryPayment: false`). A limit that ends while the payment is being created — node reads, GasFree relay reads, signing — fails with `timeout` and `phase` `create_payment` or `sign`, and no request of the payment starts after it. An interrupted payment carries the [payment details](#payment-details) above |

## Script safety

The rules of [Script safety](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#script-safety-never-mistake-submitted-for-confirmed) hold, with this addition:

- **No `--wait` on payments.** `x402 pay` and `x402 roundtrip` settle through their service, so `--wait` and `--no-wait` fail with `invalid_option` there and nothing is sent.
