# Machine interface of the protocol plugins

What the `gasfree`, `erc8004`, `x402` and `bai` plugins add to the wallet-cli machine contract. The envelope, exit codes, global options, time limit, `--wait` / `--no-wait`, dry run and unknown-outcome rules are those of [wallet-cli's machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md); this page covers only what is specific to these plugins. Each command's fields are on its [reference page](commands/index.md).

While a plugin is installed, `wallet-cli --json-schema` lists its commands under `commands[]` and its error codes under `errorCodes`, and the envelope of each of its commands carries `meta.plugin: {"name", "version"}`.

## Progress on stderr

Long-running `x402` and `bai` commands report progress on stderr: `⏳ …` lines in text mode, and one `{"type":"activity","message":"…"}` line per step in JSON mode. They are informational — ignore them or show them to a user, but never parse them for the outcome.

## Time limit

The [time limit](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#time-limit---timeout) (`--timeout`) covers these plugins as written there, with these additions:

- ERC-8004 metadata fetching keeps a 10 s safety cap of its own. ERC-8004 metadata is optional data: when the time limit ends while it is read, the command fails with `timeout` and returns no partial result.
- GasFree, x402 and B.AI report an interrupted submission as described in [Out of time after a submission](#out-of-time-after-a-submission).
- `x402 serve` applies the limit to start-up only; each request then has the limit of its own `--request-timeout` option; see [`x402 serve`](commands/x402/serve.md).

## Discovery

`x402 serve` carries `support`: on a network with no registered default token it is `needs-inputs`, and the command needs `--token`, or `--asset` with `--decimals`.

## Pagination

`x402 provider-list`, `bai recharge-orders` and `bai usage-records` report their window in [`meta.pagination`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#pagination). [`bai usage-records`](commands/bai/usage-records.md) is cursor-paged: it adds `hasMore` (boolean) and `nextCursor` (string, pass back with `--cursor`), and its `total` is always `null`.

## Error codes

The codes below are published in `errorCodes` while the plugin that raises them is installed. Branch on the exit code first, as for every code.

Codes at exit **2** (usage — fix the call):

| Code | Plugin | Meaning |
|---|---|---|
| `unsupported_token` | gasfree | The selected provider or command does not support that token |
| `gasfree_credentials_missing` | gasfree, x402, bai | GasFree credentials are not configured (set them with `config <key> --api-key-stdin`) |
| `bai_credentials_missing` | bai | No B.AI API key is configured. Set it with `config baiApiKey --api-key-stdin` |

Codes at exit **1** (execution — runtime failure):

| Code | Plugin | Meaning |
|---|---|---|
| `gasfree_auth_failed` / `gasfree_rejected` | gasfree | The GasFree service rejected the credentials (HTTP 401/403), or refused the transfer (any other 4xx except 404 and 429) |
| `gasfree_integrity` | gasfree | A GasFree receipt or polled record does not match the signed authorization; see [Out of time after a submission](#out-of-time-after-a-submission) |
| `agent_not_found` | erc8004 | No Agent with that id in the selected network's registry — `erc8004 show`, and the `erc8004` writes (decoded from the registry's revert before signing) |
| `amount_exceeds_limit` / `no_matching_requirement` | x402 | `x402 pay`, with or without `--dry-run`: the price is above `--max-amount` / `--max-raw-amount`, or no payment route offered by the endpoint matches the selected network, `--token`, `--asset`, or `--scheme`. Raised before signing (`details.paymentStatus: "not_sent"`) |
| `gasfree_insufficient_balance` / `gasfree_not_activated` / `gasfree_asset_unsupported` | x402, bai | An `exact_gasfree` x402 payment: the GasFree account cannot cover payment plus maximum fee, is not activated, or does not hold the selected token contract (check the network, token and `--gasfree-relay`). Raised before anything is sent (`details.paymentStatus: "not_sent"`) |
| `permit2_allowance_required` / `approval_reset_required` | x402, bai | An x402 payment needs a token allowance first, or the token needs its allowance reset to zero before a new one |
| `fee_cap_exceeded` / `payer_mismatch` | x402, bai | An x402 authorization is refused before signing: the GasFree fee is above the cap, or the payload names another payer |
| `invalid_settlement` / `invalid_x402_response` | x402, bai | A paid response carried an invalid settlement receipt, or an x402 response could not be decoded |
| `provider_not_found` / `catalog_schema_unsupported` | x402 | `x402 provider-show` / `endpoint-list`: no provider by that name; or the downloaded catalog uses a version this build cannot read |
| `port_in_use` | x402, bai | `x402 serve` / `roundtrip`: the requested local port is taken. `x402 serve --daemon` reports a background server that failed to start, including on a taken port, as `provider_error` with `error.details.logFile` |
| `bai_auth_failed` / `bai_rejected` | bai | B.AI rejected the API key, or refused an operation for a recognized business reason (`error.details.reason`) |

wallet-cli codes these plugins raise with a meaning of their own:

| Code | Meaning in these plugins |
|---|---|
| `provider_error` | Also a malformed GasFree payload, a failed GasFree request, or a 5xx status from GasFree. GasFree's other statuses have their own codes: 401/403 `gasfree_auth_failed`, 404 `not_found`, 429 `provider_rate_limited`, any other 4xx `gasfree_rejected` |
| `provider_rate_limited` | Also HTTP 429 from GasFree, B.AI, an x402 facilitator, a GasFree relay or endpoint, or the x402 provider catalog. A B.AI error also carries `procedure` and `retryPayment: false`. An x402 error adds the [payment details](#x402-and-bai-payment-details) — a 429 during settlement is `paymentStatus: "unknown"` |
| `not_found` | Also a GasFree resource that does not exist |
| `not_authorized` | `erc8004 update` / `transfer` / `approve`: the account is neither the Agent's owner nor an operator allowed to do this, decoded from the registry's revert before signing |
| `signed_payload_mismatch` | An x402 authorization whose signature covers a different struct than requested |

## Unknown outcome

[`error.details.outcome: "unknown"`](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#unknown-outcome-errordetailsoutcome) also appears on `gasfree transfer` (including a `gasfree_integrity` failure after the submission), on an x402 or B.AI payment whose `paymentStatus` is `unknown`, and on the order B.AI creates before a `bai recharge` payment. When there is no `txId`, reconcile with the command's own evidence: the GasFree `nonce` or `traceId`, `candidateTxHash`, the B.AI order.

## x402 and B.AI payment details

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

These commands do not submit a chain transaction of their own, so a deadline that ends after their submission is reported this way:

| Command | Result |
|---|---|
| `gasfree transfer` | The provider accepted the transfer but the time limit ended the wait for its outcome: exit `0`, the submitted receipt with its `traceId`, and a warning. The reply to the submission was lost: `timeout` or `provider_error` with `paymentStatus: "unknown"`, `outcome: "unknown"`, `retryPayment: false`, and `network`, `serviceProvider`, `owner`, `from` (the GasFree address), `to`, `token`, `tokenAddress`, `amount`, `authorizedMaxFee`, `nonce`, `deadline` (the authorization's expiry, unix seconds), and `permitDigest` in `error.details`. No `traceId` is known and the signature is not included. The CLI does not look the transfer up afterwards: compare the `nonce` that [`gasfree info`](commands/gasfree/info.md) reports with `details.nonce` before you transfer again. A receipt or polled record that does not match the signed authorization fails with `gasfree_integrity`, `traceId` and `outcome: "unknown"`; check it with [`gasfree trace`](commands/gasfree/trace.md) before you transfer again |
| `x402 pay`, `x402 roundtrip` | No paid request is sent with less than 2000 ms left (`timeout`, `phase: "payment_request"`, `paymentStatus: "not_sent"`, `retryPayment: false`). A limit that ends while the payment is being created — node reads, GasFree relay reads, signing — fails with `timeout` and `phase` `create_payment` or `sign`, and no request of the payment starts after it. An interrupted payment carries the [payment details](#x402-and-bai-payment-details) above |
| `bai recharge` | The time ran out after the payment and before it was reported to B.AI: exit `0` with `creditStatus: "unconfirmed"`, the `txHash`, `retryPayment: false`, `code: "timeout"`, and a warning to report it with `bai report-recharge`. Do not pay again. A payment the time limit refused before its request was sent fails with `timeout` and `paymentStatus: "not_sent"`. When the reply to the order creation is lost (a `timeout`, a 5xx, a dropped connection or a reply that does not parse), the error carries `outcome: "unknown"` and no payment details: no payment was made, but B.AI may hold an unpaid order |

## Script safety

The rules of [Script safety](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#script-safety-never-mistake-submitted-for-confirmed) hold, with these additions:

- **`gasfree transfer`** waits for its outcome by default, like a broadcast command, but polls the GasFree trace instead of the chain, with its own rules: it retries a poll that could not reach the service, got a 5xx status, or timed out; any other failed poll ends the wait, and the command returns the submitted receipt with a plain-text warning that names the error code and the `gasfree trace` command to follow it with. A trace that does not match the signed authorization, changes its id, or moves back to an earlier state fails with `gasfree_integrity`, `traceId`, and `outcome: "unknown"`.
- **GasFree transfers are the exception to `tx status`.** `gasfree transfer` submits to a provider, not directly to a node: the submitted receipt carries a `traceId` (not a `txId`), and progress follows the provider's states — `WAITING` → `INPROGRESS` → `CONFIRMING` → `SUCCEED` / `FAILED`. The command follows these states by default; after `--no-wait`, follow them with [`gasfree trace <traceId>`](commands/gasfree/trace.md) rather than `tx status`; a `txId` appears only once the provider puts it on-chain.
- **Agent ids arrive only with confirmation.** `erc8004 register` puts the requested `uri` in `data.identity` at once, and adds `identity.agentId` (a decimal string) only when a confirmed registration event can be read. `erc8004 update` reports `identity.agentId`, `oldURI` and `requestedURI`, plus `newURI` after confirmation; `erc8004 transfer` reports `agentId`, `oldOwner` and `requestedOwner`, plus `newOwner` after confirmation. `erc8004 approve` reports `agentId` and `operator` (the zero address for `--revoke`). `erc8004 add-operator` and `remove-operator` report `operator` and `requestedApproval`, plus `approved` — read back from the registry — after confirmation.
- **No `--wait` on payments.** `x402 pay`, `x402 roundtrip` and `bai recharge` settle through their service, so `--wait` and `--no-wait` fail with `invalid_option` there and nothing is sent.
