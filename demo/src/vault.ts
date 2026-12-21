import { createHash } from "node:crypto";
import { Address, Operation, nativeToScVal, type xdr } from "@stellar/stellar-sdk";

/** The sha256 of the wasm, which is its on-chain code hash. */
export function wasmHash(wasm: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("sha256").update(wasm).digest());
}

export function uploadWasmOp(wasm: Uint8Array): xdr.Operation {
  return Operation.uploadContractWasm({ wasm });
}

/** Deploys the vault with constructor arguments (sac, issuer); the issuer is the deployer. */
export function deployVaultOp(issuer: string, hash: Uint8Array, sac: string, salt: Uint8Array): xdr.Operation {
  return Operation.createCustomContract({
    address: Address.fromString(issuer),
    wasmHash: hash,
    salt,
    constructorArgs: [new Address(sac).toScVal(), new Address(issuer).toScVal()],
  });
}

export type VaultFunction =
  | "deposit"
  | "withdraw"
  | "clawback_holder"
  | "reconcile"
  | "shares_of"
  | "assets_of"
  | "total_shares"
  | "total_assets";

export const addressArg = (a: string): xdr.ScVal => new Address(a).toScVal();
export const i128Arg = (n: bigint): xdr.ScVal => nativeToScVal(n, { type: "i128" });

/** A call to one vault entry point or view. */
export function vaultCallOp(vault: string, fn: VaultFunction, args: xdr.ScVal[]): xdr.Operation {
  return Operation.invokeContractFunction({ contract: vault, function: fn, args });
}
