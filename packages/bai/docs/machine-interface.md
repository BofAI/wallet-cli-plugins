# Machine interface: B.AI

The envelope, exit codes, global options, time limit, `--wait` / `--no-wait`, dry run and unknown-outcome rules are those of [wallet-cli's machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md); this page covers only what is specific to this plugin. Each command's fields are on its [reference page](commands/index.md).

For discovery and `meta.plugin` attribution, including plugins that cannot load and failures before command resolution, see [wallet-cli's plugin contract](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#plugins).

## Progress on stderr

Long-running `bai` commands report progress on stderr: `⏳ …` lines in text mode, and one `{"type":"activity","message":"…"}` line per step in JSON mode. They are informational — ignore them or show them to a user, but never parse them for the outcome.

## Time limit

The [time limit](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#time-limit---timeout) (`--timeout`) covers this plugin as written there, with this addition:

- B.AI reports an interrupted submission as described in [Out of time after a submission](#out-of-time-after-a-submission).

## Pagination

`bai recharge-orders` and `bai usage-records` report their window in [`meta.pagination`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#pagination). [`bai usage-records`](commands/usage-records.md) is cursor-paged: it adds `hasMore` (boolean) and `nextCursor` (string, pass back with `--cursor`), and its `total` is always `null`.

## Error codes

The codes below are published in `errorCodes` when this plugin loads successfully. Branch on the exit code first, as for every code.

Codes at exit **2** (usage — fix the call):

| Code | Meaning |
|---|---|
| `gasfree_credentials_missing` | GasFree credentials are not configured (set them with `config <key> --api-key-stdin`) |
| `bai_credentials_missing` | No B.AI API key is configured. Set it with `config baiApiKey --api-key-stdin` |

Codes at exit **1** (execution — runtime failure):

| Code | Meaning |
|---|---|
| `gasfree_insufficient_balance` / `gasfree_not_activated` / `gasfree_asset_unsupported` | An `exact_gasfree` x402 payment: the GasFree account cannot cover payment plus maximum fee, is not activated, or does not hold the selected token contract (check the network, token and `--gasfree-relay`). Raised before anything is sent (`details.paymentStatus: "not_sent"`) |
| `permit2_allowance_required` / `approval_reset_required` | An x402 payment needs a token allowance first, or the token needs its allowance reset to zero before a new one |
| `fee_cap_exceeded` / `payer_mismatch` | An x402 authorization is refused before signing: the GasFree fee is above the cap, or the payload names another payer |
| `invalid_settlement` / `invalid_x402_response` | A paid response carried an invalid settlement receipt, or an x402 response could not be decoded |
| `port_in_use` | The requested local port is taken |
| `bai_auth_failed` / `bai_rejected` | B.AI rejected the API key, or refused an operation for a recognized business reason (`error.details.reason`) |

wallet-cli codes this plugin raises with a meaning of its own:

| Code | Meaning in this plugin |
|---|---|
| `provider_rate_limited` | Also HTTP 429 from B.AI, an x402 facilitator, or a GasFree relay or endpoint. A B.AI error also carries `procedure` and `retryPayment: false`. An x402 error adds the [payment details](#payment-details) — a 429 during settlement is `paymentStatus: "unknown"` |
| `provider_error` | Also HTTP 403 from an x402 facilitator at `verify` (`details.phase: "verify"`, `details.httpStatus: 403`). The message adds that the facilitator refused verification, and that a paywall advertising a loopback or private resource URL can cause this |
| `signed_payload_mismatch` | An x402 authorization whose signature covers a different struct than requested |

## Unknown outcome

[`error.details.outcome: "unknown"`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#unknown-outcome-errordetailsoutcome) also appears on a B.AI payment whose `paymentStatus` is `unknown`, and on the order B.AI creates before a `bai recharge` payment. When there is no `txId`, reconcile with the command's own evidence: `candidateTxHash`, the B.AI order.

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
| `orderId` | `bai recharge`: B.AI's id of the order created before the payment, when B.AI returned one |

**Treat `paymentStatus: "unknown"` as possibly paid.** A payment whose request was never sent, even after it was signed, reports `not_sent`; once the paid request is sent, an error without a settlement receipt reports `unknown`.

## Out of time after a submission

This command does not submit a chain transaction of its own, so a deadline that ends after its submission is reported this way:

| Command | Result |
|---|---|
| `bai recharge` | The time ran out after the payment and before it was reported to B.AI: exit `0` with `creditStatus: "unconfirmed"`, the `txHash`, `retryPayment: false`, `code: "timeout"`, and a warning to report it with `bai report-recharge`. Do not pay again. A payment the time limit refused before its request was sent fails with `timeout` and `paymentStatus: "not_sent"`. When the reply to the order creation is lost (a `timeout`, a 5xx, a dropped connection or a reply that does not parse), the error carries `outcome: "unknown"` and no payment details: no payment was made, but B.AI may hold an unpaid order |

## Script safety

The rules of [Script safety](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#script-safety-never-mistake-submitted-for-confirmed) hold, with this addition:

- **No `--wait` on payments.** `bai recharge` settles through its service, so `--wait` and `--no-wait` fail with `invalid_option` there and nothing is sent.
