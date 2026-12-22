/** Reading a vault and building the calls on it. */
import { Address, Asset, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { addressArg, i128Arg, invoke } from "./asset.js";
import type { Chain } from "./client.js";

export interface VaultInfo {
  id: string;
  /** The asset's Stellar Asset Contract. */
  sac: string;
  asset: Asset;
  code: string;
  /** Who may claw back: the asset contract's admin. */
  admin: string;
  symbol: string;
  shareDecimals: number;
  totalAssets: bigint;
  totalShares: bigint;
}

export interface Position {
  address: string;
  /** The account exists on the network. */
  funded: boolean;
  trustline: boolean;
  /** False when the issuer froze the holder or there is no trustline. */
  authorized: boolean;
  /** Frozen in the vault itself, which the holder cannot undo. */
  frozen: boolean;
  wallet: bigint;
  shares: bigint;
  /** What the shares are worth, in asset units. */
  value: bigint;
}

export interface Loss {
  seq: number;
  ledger: number;
  timestamp: number;
  /** The named depositor; undefined when nobody was named and everyone shared it. */
  holder?: string;
  amount: bigint;
  sharesBurned: bigint;
  assetsBefore: bigint;
  sharesBefore: bigint;
}

/** The asset contract's `name()` is "CODE:ISSUER". */
export function parseAssetName(name: string): Asset {
  const [code, issuer] = name.split(":");
  if (!issuer) throw new Error(`The vault's asset "${name}" is not an issued Stellar asset.`);
  return new Asset(code, issuer);
}

export async function readVault(chain: Chain, id: string): Promise<VaultInfo> {
  const read = (method: string) => chain.read(invoke(id, method));
  const sac = String(await read("query_asset"));
  const [name, admin, symbol, decimals, totalAssets, totalShares] = await Promise.all([
    chain.read(invoke(sac, "name")),
    read("issuer"),
    read("symbol"),
    read("decimals"),
    read("total_assets"),
    read("total_supply"),
  ]);
  const asset = parseAssetName(String(name));
  return {
    id,
    sac,
    asset,
    code: asset.getCode(),
    admin: String(admin),
    symbol: String(symbol),
    shareDecimals: Number(decimals),
    totalAssets: BigInt(totalAssets as bigint),
    totalShares: BigInt(totalShares as bigint),
  };
}

export async function readPosition(chain: Chain, vault: VaultInfo, address: string): Promise<Position> {
  const account = await chain.horizon.loadAccount(address).catch(() => undefined);
  const line = account?.balances.find(
    (b) => "asset_code" in b && b.asset_code === vault.code && b.asset_issuer === vault.asset.getIssuer(),
  );
  // the issuer of an asset holds it without a trustline
  const trustline = line !== undefined || address === vault.asset.getIssuer();
  const [shares, authorized, frozen] = await Promise.all([
    chain.read(invoke(vault.id, "balance", [addressArg(address)])),
    chain.read(invoke(vault.id, "is_authorized", [addressArg(address)])),
    chain.read(invoke(vault.id, "is_frozen", [addressArg(address)])),
  ]);
  const held = BigInt(shares as bigint);
  const value = held === 0n ? 0n : BigInt((await chain.read(invoke(vault.id, "convert_to_assets", [i128Arg(held)]))) as bigint);
  return {
    address,
    funded: account !== undefined,
    trustline,
    authorized: Boolean(authorized),
    frozen: Boolean(frozen),
    wallet: line ? BigInt(Math.round(Number(line.balance) * 1e7)) : 0n,
    shares: held,
    value,
  };
}

/** Mirrors `MAX_PAGE` in the contract. */
const LOSS_PAGE = 20;

interface RawLoss {
  seq: number;
  ledger: number;
  timestamp: bigint;
  holder: string | null | undefined;
  amount: bigint;
  shares_burned: bigint;
  assets_before: bigint;
  shares_before: bigint;
}

export function toLoss(raw: RawLoss): Loss {
  return {
    seq: raw.seq,
    ledger: raw.ledger,
    timestamp: Number(raw.timestamp),
    holder: raw.holder ?? undefined,
    amount: raw.amount,
    sharesBurned: raw.shares_burned,
    assetsBefore: raw.assets_before,
    sharesBefore: raw.shares_before,
  };
}

/** The whole loss log, oldest first. */
export async function readLosses(chain: Chain, vault: string): Promise<Loss[]> {
  const count = Number(await chain.read(invoke(vault, "loss_count")));
  const pages = [];
  for (let start = 0; start < count; start += LOSS_PAGE) {
    const args = [nativeToScVal(start, { type: "u32" }), nativeToScVal(LOSS_PAGE, { type: "u32" })];
    pages.push(chain.read(invoke(vault, "losses", args)));
  }
  return (await Promise.all(pages)).flatMap((page) => (page as RawLoss[]).map(toLoss));
}

/** The holder deposits their own assets for their own shares (SEP-56 `deposit`). */
export const depositOp = (vault: string, holder: string, assets: bigint): xdr.Operation =>
  invoke(vault, "deposit", [i128Arg(assets), addressArg(holder), addressArg(holder), addressArg(holder)]);

/** Takes exactly `assets` out (SEP-56 `withdraw`). */
export const withdrawOp = (vault: string, holder: string, assets: bigint): xdr.Operation =>
  invoke(vault, "withdraw", [i128Arg(assets), addressArg(holder), addressArg(holder), addressArg(holder)]);

/** Cashes exactly `shares` (SEP-56 `redeem`). `receiver` defaults to the holder. */
export const redeemOp = (vault: string, holder: string, shares: bigint, receiver: string = holder): xdr.Operation =>
  invoke(vault, "redeem", [i128Arg(shares), addressArg(receiver), addressArg(holder), addressArg(holder)]);

/**
 * Admin only: freeze or unfreeze a holder's shares. Unlike the asset's own flag, the
 * holder cannot clear this by reopening their trustline.
 */
export const setFrozenOp = (vault: string, holder: string, frozen: boolean): xdr.Operation =>
  invoke(vault, "set_frozen", [addressArg(holder), xdr.ScVal.scvBool(frozen)]);

/** Admin only. `amount` 0 takes the holder's whole position. */
export const clawbackHolderOp = (vault: string, holder: string, amount: bigint): xdr.Operation =>
  invoke(vault, "clawback_holder", [addressArg(holder), i128Arg(amount)]);

export const reconcileOp = (vault: string): xdr.Operation => invoke(vault, "reconcile");

export function deployVaultOp(
  deployer: string,
  wasmHash: Uint8Array,
  sac: string,
  code: string,
  salt: Uint8Array,
): xdr.Operation {
  const text = (value: string) => nativeToScVal(value, { type: "string" });
  return Operation.createCustomContract({
    address: Address.fromString(deployer),
    wasmHash,
    salt,
    constructorArgs: [addressArg(sac), text(`Clawback-Aware Vault ${code}`), text(`cv${code}`)],
  });
}
