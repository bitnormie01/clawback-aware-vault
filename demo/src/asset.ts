import {
  type Account,
  Address,
  Asset,
  AuthClawbackEnabledFlag,
  AuthRevocableFlag,
  BASE_FEE,
  Operation,
  type Transaction,
  TransactionBuilder,
  nativeToScVal,
  type xdr,
} from "@stellar/stellar-sdk";
import { UNITS_PER_TOKEN } from "./report.js";

export const ASSET_CODE = "CAV";

/** The demo's classic asset, issued by this run's issuer. */
export function cavAsset(issuer: string): Asset {
  return new Asset(ASSET_CODE, issuer);
}

/** The SAC's contract ID for the asset on this network. */
export function sacId(issuer: string, passphrase: string): string {
  return cavAsset(issuer).contractId(passphrase);
}

/** Asset units (7 decimals) to a classic amount string, e.g. 10_000_000_000n -> "1000.0000000". */
export function unitsToAmount(units: bigint): string {
  const whole = units / UNITS_PER_TOKEN;
  const fraction = (units % UNITS_PER_TOKEN).toString().padStart(7, "0");
  return `${whole}.${fraction}`;
}

function classic(source: Account, passphrase: string, op: xdr.Operation): Transaction {
  return new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(op)
    .setTimeout(60)
    .build();
}

/** Issuer sets AUTH_REVOCABLE and AUTH_CLAWBACK_ENABLED. Unsigned. */
export function setFlagsTx(issuer: Account, passphrase: string): Transaction {
  return classic(issuer, passphrase, Operation.setOptions({ setFlags: AuthRevocableFlag | AuthClawbackEnabledFlag }));
}

/** Holder adds a trustline to the asset. Unsigned. */
export function trustTx(holder: Account, issuer: string, passphrase: string): Transaction {
  return classic(holder, passphrase, Operation.changeTrust({ asset: cavAsset(issuer) }));
}

/** Issuer pays `to` an amount in asset units. Unsigned. */
export function paymentTx(issuer: Account, to: string, units: bigint, passphrase: string): Transaction {
  return classic(
    issuer,
    passphrase,
    Operation.payment({ destination: to, asset: cavAsset(issuer.accountId()), amount: unitsToAmount(units) }),
  );
}

/** Closes `donor` and moves all of its XLM to `destination`. Unsigned. */
export function mergeTx(donor: Account, destination: string, passphrase: string): Transaction {
  return classic(donor, passphrase, Operation.accountMerge({ destination }));
}

/** Deploys the asset's SAC. */
export function deploySacOp(issuer: string): xdr.Operation {
  return Operation.createStellarAssetContract({ asset: cavAsset(issuer) });
}

/** The issuer's plain SAC clawback from `from`, naming nobody inside the vault. */
export function sacClawbackOp(sac: string, from: string, units: bigint): xdr.Operation {
  return Operation.invokeContractFunction({
    contract: sac,
    function: "clawback",
    args: [new Address(from).toScVal(), nativeToScVal(units, { type: "i128" })],
  });
}

/** The SAC's balance(holder) view. */
export function balanceOp(sac: string, holder: string): xdr.Operation {
  return Operation.invokeContractFunction({
    contract: sac,
    function: "balance",
    args: [new Address(holder).toScVal()],
  });
}

/** The slice of Horizon.Server that reads an account's flags. */
export interface FlagReader {
  loadAccount(id: string): Promise<{ flags: { auth_revocable: boolean; auth_clawback_enabled: boolean } }>;
}

export async function readIssuerFlags(horizon: FlagReader, issuer: string): Promise<{ revocable: boolean; clawback: boolean }> {
  const account = await horizon.loadAccount(issuer);
  return { revocable: account.flags.auth_revocable, clawback: account.flags.auth_clawback_enabled };
}

/** The slice of Horizon.Server that reads an account's balances. */
export interface BalanceReader {
  loadAccount(id: string): Promise<{ balances: { asset_type: string; balance: string }[] }>;
}

/** The account's XLM balance in stroops. */
export async function xlmBalance(horizon: BalanceReader, id: string): Promise<bigint> {
  const account = await horizon.loadAccount(id);
  const native = account.balances.find((line) => line.asset_type === "native");
  return BigInt((native?.balance ?? "0").replace(".", ""));
}
