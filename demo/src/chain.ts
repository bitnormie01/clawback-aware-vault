/** Who acts in the demo. Secrets never leave the Chain implementation. */
export type Label = "issuer" | "A" | "B";

/** A contract event, decoded: symbols and addresses as strings, i128 as decimal strings. */
export interface ContractEvent {
  contractId: string;
  topics: string[];
  data: Record<string, string>;
}

/** A landed transaction. `returnValue` is set when the call returned an integer. */
export interface TxResult {
  hash: string;
  returnValue?: bigint;
  events: ContractEvent[];
}

/**
 * Every chain action the scenario takes. Methods take public keys (G...) and contract
 * IDs (C...), never secrets. Implementations hold the asset, SAC and vault from earlier
 * calls, so calls must come in scenario order; an out-of-order call throws
 * ChainError kind "order".
 */
export interface Chain {
  newAccount(label: Label): Promise<string>;
  setClawbackFlags(issuer: string): Promise<TxResult>;
  issuerFlags(issuer: string): Promise<{ revocable: boolean; clawback: boolean }>;
  deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }>;
  trust(holder: string): Promise<TxResult>;
  pay(to: string, amount: bigint): Promise<TxResult>;
  deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }>;
  deposit(from: string, amount: bigint): Promise<TxResult>;
  withdraw(owner: string, shares: bigint): Promise<TxResult>;
  clawbackHolder(user: string, amount: bigint): Promise<TxResult>;
  sacClawback(from: string, amount: bigint): Promise<TxResult>;
  reconcile(): Promise<TxResult>;
  sharesOf(user: string): Promise<bigint>;
  assetsOf(user: string): Promise<bigint>;
  balance(holder: string): Promise<bigint>;
}
