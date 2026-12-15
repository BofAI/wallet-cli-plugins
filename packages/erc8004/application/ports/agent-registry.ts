import type { NetworkDescriptor, TxReceiptView } from "@tron-walletcli/plugin-sdk/domain";
import type { ExecutionDeadline } from "@tron-walletcli/plugin-sdk/application";
import type { TransactionScope } from "@tron-walletcli/plugin-sdk/application";
import type {
  EvmContractWriteInput,
  ApprovalKind,
  GovernanceTransactionInput,
} from "@tron-walletcli/plugin-sdk/application";
import type { TronContractParameter } from "@tron-walletcli/plugin-sdk/application";
import type { Sun } from "@tron-walletcli/plugin-sdk/domain";

export interface EvmContractPort {
  call(
    deadline: ExecutionDeadline,
    network: NetworkDescriptor,
    contract: string,
    method: string,
    params: Array<{ type: string; value: unknown }>,
  ): Promise<{ result: string }>;
  send(
    scope: TransactionScope,
    network: NetworkDescriptor,
    input: EvmContractWriteInput,
  ): Promise<TxReceiptView>;
}

export interface TronContractPort {
  call(
    deadline: ExecutionDeadline,
    network: NetworkDescriptor,
    contract: string,
    method: string,
    params: TronContractParameter[],
  ): Promise<{ result: string[] }>;
  send(
    scope: TransactionScope,
    network: NetworkDescriptor,
    input: GovernanceTransactionInput & {
      contract: string;
      method: string;
      approvalKind?: ApprovalKind;
      parameters: TronContractParameter[];
      callValueSun: Sun;
      feeLimit: Sun;
    },
  ): Promise<TxReceiptView>;
}

export interface AgentContractPorts {
  evm: EvmContractPort;
  tron: TronContractPort;
}
