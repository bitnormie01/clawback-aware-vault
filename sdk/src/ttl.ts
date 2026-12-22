/**
 * Testnet charges rent. These are the entries a vault needs to stay readable, and the
 * transaction that pays their rent further ahead than the contract's own 30 days.
 */
import { Address, Operation, SorobanDataBuilder, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { hexToBytes } from "./setup.js";

export const LEDGERS_PER_DAY = 17_280;

export function instanceKey(contract: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

export function codeKey(wasmHash: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: hexToBytes(wasmHash) }));
}

/** A persistent entry under a `#[contracttype]` enum key such as `Loss(3)`. */
export function enumKey(contract: string, variant: string, value: xdr.ScVal): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant), value]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

export function unitKey(contract: string, variant: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant)]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

/** Code, both instances, the share supply, each holder's balance and freeze, and each log entry. */
export function vaultKeys(vault: {
  id: string;
  sac: string;
  wasmHash: string;
  holders: string[];
  losses: number;
}): xdr.LedgerKey[] {
  const holders = vault.holders.filter((h) => StrKey.isValidEd25519PublicKey(h) || StrKey.isValidContract(h));
  return [
    codeKey(vault.wasmHash),
    instanceKey(vault.id),
    instanceKey(vault.sac),
    unitKey(vault.id, "TotalSupply"),
    ...holders.map((h) => enumKey(vault.id, "Balance", new Address(h).toScVal())),
    ...holders.map((h) => enumKey(vault.id, "Frozen", new Address(h).toScVal())),
    ...Array.from({ length: vault.losses }, (_, seq) => enumKey(vault.id, "Loss", nativeToScVal(seq, { type: "u32" }))),
  ];
}

export function extendOperation(days: number): xdr.Operation {
  return Operation.extendFootprintTtl({ extendTo: days * LEDGERS_PER_DAY });
}

export function readOnlyFootprint(keys: xdr.LedgerKey[]): xdr.SorobanTransactionData {
  return new SorobanDataBuilder().setReadOnly(keys).build();
}
