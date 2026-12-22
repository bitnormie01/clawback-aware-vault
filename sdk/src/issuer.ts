/**
 * The issuer's helper. An issuer that means to claw back one account has to look in
 * two places: the account's own balance, and its position inside each vault that holds
 * the asset. A plain clawback of a vault's balance would charge every depositor, so
 * this plans the calls that charge only the named one.
 */
import { sacClawbackOp, setAuthorizedOp } from "./asset.js";
import type { Chain } from "./client.js";
import { VaultError } from "./errors.js";
import type { Progress } from "./setup.js";
import type { Signer } from "./signer.js";
import { clawbackHolderOp, readPosition, setFrozenOp, type VaultInfo } from "./vault.js";

export interface Holdings {
  wallet: bigint;
  /** Without one there is no asset balance to freeze. */
  trustline: boolean;
  /** The holder's position in each vault, in asset units. */
  vaults: { vault: string; value: bigint }[];
}

export type PlanStep =
  | { kind: "freeze" | "unfreeze"; vault: string }
  | { kind: "freeze-asset" | "unfreeze-asset" }
  | { kind: "wallet"; amount: bigint }
  | { kind: "vault"; vault: string; amount: bigint; whole: boolean };

export interface ClawbackPlan {
  holder: string;
  /** What the steps take in total. */
  total: bigint;
  /** How much of the requested amount the holder no longer has anywhere known. */
  shortfall: bigint;
  steps: PlanStep[];
}

export interface PlanOptions {
  /** Freeze first, so the holder cannot move funds between the calls. Default true. */
  freeze?: boolean;
  /** Unfreeze afterwards. Default false: the issuer decides when. */
  unfreeze?: boolean;
}

/**
 * A freeze is two different locks. Each vault keeps its own, which the holder cannot
 * clear; the asset's covers the wallet balance.
 */
export function freezeSteps(holdings: Holdings, freeze: boolean): PlanStep[] {
  const vaults: PlanStep[] = holdings.vaults.map(({ vault }) => ({ kind: freeze ? "freeze" : "unfreeze", vault }));
  if (!holdings.trustline) return vaults;
  return [...vaults, { kind: freeze ? "freeze-asset" : "unfreeze-asset" }];
}

/** Takes from the holder's own balance first, then from vaults in the order given. */
export function planClawback(
  holder: string,
  amount: bigint | "all",
  holdings: Holdings,
  options: PlanOptions = {},
): ClawbackPlan {
  if (amount !== "all" && amount <= 0n) throw new VaultError("Name an amount above zero, or all.");
  const held = holdings.vaults.reduce((sum, v) => sum + v.value, holdings.wallet);
  if (held === 0n) throw new VaultError("This account holds none of the asset, in its wallet or in a vault.");
  let wanted = amount === "all" ? held : amount;
  const shortfall = wanted > held ? wanted - held : 0n;
  wanted -= shortfall;

  const steps: PlanStep[] = options.freeze === false ? [] : freezeSteps(holdings, true);
  const fromWallet = wanted < holdings.wallet ? wanted : holdings.wallet;
  if (fromWallet > 0n) steps.push({ kind: "wallet", amount: fromWallet });
  let left = wanted - fromWallet;
  for (const { vault, value } of holdings.vaults) {
    const take = left < value ? left : value;
    if (take === 0n) continue;
    steps.push({ kind: "vault", vault, amount: take, whole: take === value });
    left -= take;
  }
  if (options.unfreeze) steps.push(...freezeSteps(holdings, false));
  return { holder, total: wanted, shortfall, steps };
}

/** Reads what `holder` has in its wallet and in each of `vaults`. */
export async function readHoldings(chain: Chain, vaults: VaultInfo[], holder: string): Promise<Holdings> {
  if (vaults.length === 0) throw new VaultError("Name at least one vault.");
  if (vaults.some((v) => v.id === holder)) {
    throw new VaultError("That address is a vault. Name the depositor, not the vault.");
  }
  if (vaults.some((v) => v.sac !== vaults[0].sac)) {
    throw new VaultError("All vaults must hold the same asset.");
  }
  const positions = await Promise.all(vaults.map((vault) => readPosition(chain, vault, holder)));
  return {
    wallet: positions[0].wallet,
    trustline: positions[0].trustline,
    vaults: positions.map((p, i) => ({ vault: vaults[i].id, value: p.value })),
  };
}

/** Sends the plan's steps in order, each signed by the asset admin. */
export async function executeClawback(
  chain: Chain,
  admin: Signer,
  sac: string,
  plan: ClawbackPlan,
  progress: Progress = () => {},
): Promise<string[]> {
  const hashes: string[] = [];
  for (const step of plan.steps) {
    const { hash } = await chain.send(admin, [stepOperation(step, sac, plan.holder)]);
    hashes.push(hash);
    progress({ label: describeStep(step), hash });
  }
  return hashes;
}

function stepOperation(step: PlanStep, sac: string, holder: string) {
  switch (step.kind) {
    case "freeze":
    case "unfreeze":
      return setFrozenOp(step.vault, holder, step.kind === "freeze");
    case "freeze-asset":
    case "unfreeze-asset":
      return setAuthorizedOp(sac, holder, step.kind === "unfreeze-asset");
    case "wallet":
      return sacClawbackOp(sac, holder, step.amount);
    case "vault":
      // 0 asks the vault for the whole position, so a price change cannot leave dust
      return clawbackHolderOp(step.vault, holder, step.whole ? 0n : step.amount);
  }
}

export function describeStep(step: PlanStep): string {
  switch (step.kind) {
    case "freeze":
      return "Freeze its vault shares";
    case "unfreeze":
      return "Unfreeze its vault shares";
    case "freeze-asset":
      return "Freeze its asset balance";
    case "unfreeze-asset":
      return "Unfreeze its asset balance";
    case "wallet":
      return "Claw back from its wallet";
    case "vault":
      return "Claw back its vault position";
  }
}
