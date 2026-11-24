# Machine interface: ERC-8004

The envelope, exit codes, global options, time limit, `--wait` / `--no-wait`, dry run and unknown-outcome rules are those of [wallet-cli's machine interface](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md); this page covers only what is specific to this plugin. Each command's fields are on its [reference page](commands/index.md).

While a plugin is installed, `wallet-cli --json-schema` lists its commands under `commands[]` and its error codes under `errorCodes`, and the envelope of each of its commands carries `meta.plugin: {"name", "version"}`.

## Time limit

The [time limit](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#time-limit---timeout) (`--timeout`) covers this plugin as written there, with this addition:

- ERC-8004 metadata fetching keeps a 10 s safety cap of its own. ERC-8004 metadata is optional data: when the time limit ends while it is read, the command fails with `timeout` and returns no partial result.

## Error codes

The codes below are published in `errorCodes` while the plugin that raises them is installed. Branch on the exit code first, as for every code.

Codes at exit **1** (execution — runtime failure):

| Code | Meaning |
|---|---|
| `agent_not_found` | No Agent with that id in the selected network's registry — `erc8004 show`, and the `erc8004` writes (decoded from the registry's revert before signing) |

wallet-cli codes this plugin raises with a meaning of its own:

| Code | Meaning in this plugin |
|---|---|
| `not_authorized` | `erc8004 update` / `transfer` / `approve`: the account is neither the Agent's owner nor an operator allowed to do this, decoded from the registry's revert before signing |

## Script safety

The rules of [Script safety](https://github.com/tronprotocol/wallet-cli/blob/develop/ts/docs/machine-interface.md#script-safety-never-mistake-submitted-for-confirmed) hold, with this addition:

- **Agent ids arrive only with confirmation.** `erc8004 register` puts the requested `uri` in `data.identity` at once, and adds `identity.agentId` (a decimal string) only when a confirmed registration event can be read. `erc8004 update` reports `identity.agentId`, `oldURI` and `requestedURI`, plus `newURI` after confirmation; `erc8004 transfer` reports `agentId`, `oldOwner` and `requestedOwner`, plus `newOwner` after confirmation. `erc8004 approve` reports `agentId` and `operator` (the zero address for `--revoke`). `erc8004 add-operator` and `remove-operator` report `operator` and `requestedApproval`, plus `approved` — read back from the registry — after confirmation.
