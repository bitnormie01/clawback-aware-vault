/** Operations on the classic asset and its Stellar Asset Contract. */
import {
  Address,
  Asset,
  AuthClawbackEnabledFlag,
  AuthRevocableFlag,
  Operation,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { formatAmount } from "./amounts.js";
import type { Chain } from "./client.js";
import type { Signer } from "./signer.js";

export const addressArg = (address: string): xdr.ScVal => new Address(address).toScVal();
export const i128Arg = (value: bigint): xdr.ScVal => nativeToScVal(value, { type: "i128" });

export function invoke(contract: string, method: string, args: xdr.ScVal[] = []): xdr.Operation {
  return Operation.invokeContractFunction({ contract, function: method, args });
}

export function sacId(asset: Asset, passphrase: string): string {
  return asset.contractId(passphrase);
}

/** Classic amount strings cannot carry thousands separators. */
const classicAmount = (units: bigint): string => formatAmount(units).replaceAll(",", "");

export const trustOp = (holder: string, asset: Asset): xdr.Operation =>
  Operation.changeTrust({ asset, source: holder });

export const payOp = (from: string, to: string, asset: Asset, units: bigint): xdr.Operation =>
  Operation.payment({ source: from, destination: to, asset, amount: classicAmount(units) });

/** AUTH_REVOCABLE lets the issuer freeze; AUTH_CLAWBACK_ENABLED lets it claw back. */
export const enableClawbackOp = (issuer: string): xdr.Operation =>
  Operation.setOptions({ source: issuer, setFlags: AuthRevocableFlag | AuthClawbackEnabledFlag });

export const deploySacOp = (asset: Asset): xdr.Operation => Operation.createStellarAssetContract({ asset });

/** Admin only: freeze (false) or unfreeze (true) a holder. */
export const setAuthorizedOp = (sac: string, holder: string, authorized: boolean): xdr.Operation =>
  invoke(sac, "set_authorized", [addressArg(holder), xdr.ScVal.scvBool(authorized)]);

/** Admin only: burn from any balance. On a vault this names no depositor. */
export const sacClawbackOp = (sac: string, from: string, units: bigint): xdr.Operation =>
  invoke(sac, "clawback", [addressArg(from), i128Arg(units)]);

export interface AssetFlags {
  revocable: boolean;
  clawback: boolean;
}

export async function readFlags(chain: Chain, issuer: string): Promise<AssetFlags> {
  const account = await chain.horizon.loadAccount(issuer);
  return { revocable: account.flags.auth_revocable, clawback: account.flags.auth_clawback_enabled };
}

/** Turns both flags on unless they already are. Balances created earlier stay unclawable. */
export async function ensureClawbackEnabled(chain: Chain, issuer: Signer): Promise<string | undefined> {
  const flags = await readFlags(chain, issuer.address);
  if (flags.revocable && flags.clawback) return undefined;
  return (await chain.send(issuer, [enableClawbackOp(issuer.address)])).hash;
}
