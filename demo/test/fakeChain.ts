import type { Chain, ContractEvent, Label, TxResult } from "../src/chain.js";
import { ChainError } from "../src/errors.js";

const VIRTUAL_SHARES = 1_000n;
const VIRTUAL_ASSETS = 1n;

export interface FakeOptions {
  /** Issuer flags the fake reports after set_flags (default both true). */
  flags?: { revocable: boolean; clawback: boolean };
  /** If set, clawbackHolder throws this instead of acting. */
  clawbackHolderError?: ChainError;
}

/** In-memory Chain: SAC balances, vault shares (same formulas as the vault), events. */
export class FakeChain implements Chain {
  readonly calls: string[] = [];
  private readonly options: FakeOptions;
  private keys = new Map<Label, string>();
  private issuer?: string;
  private sac?: string;
  private vault?: string;
  private balances = new Map<string, bigint>();
  private shares = new Map<string, bigint>();
  private totalShares = 0n;
  private recordedAssets = 0n;
  private txCount = 0;

  constructor(options: FakeOptions = {}) {
    this.options = options;
  }

  private tx(events: ContractEvent[] = [], returnValue?: bigint): TxResult {
    this.txCount += 1;
    return { hash: this.txCount.toString(16).padStart(64, "0"), returnValue, events };
  }

  private requireSac(): string {
    if (!this.sac) throw new ChainError({ kind: "order", message: "SAC not deployed" });
    return this.sac;
  }

  private requireVault(): string {
    if (!this.vault) throw new ChainError({ kind: "order", message: "vault not deployed" });
    return this.vault;
  }

  private bal(holder: string): bigint {
    return this.balances.get(holder) ?? 0n;
  }

  private move(from: string, to: string, amount: bigint): void {
    if (this.bal(from) < amount) throw new ChainError({ kind: "sac", code: 10, message: "balance too low" });
    this.balances.set(from, this.bal(from) - amount);
    this.balances.set(to, this.bal(to) + amount);
  }

  private burn(from: string, amount: bigint): void {
    this.balances.set(from, this.bal(from) - amount);
  }

  private sync(events: ContractEvent[]): void {
    const live = this.bal(this.requireVault());
    if (live < this.recordedAssets) {
      const loss = this.recordedAssets - live;
      this.recordedAssets = live;
      events.push({
        contractId: this.requireVault(),
        topics: ["unattributed_loss"],
        data: { amount: loss.toString(), total_assets_after: live.toString() },
      });
    } else {
      this.recordedAssets = live;
    }
  }

  private toAssetsDown(shares: bigint): bigint {
    return (shares * (this.recordedAssets + VIRTUAL_ASSETS)) / (this.totalShares + VIRTUAL_SHARES);
  }

  private toSharesDown(assets: bigint): bigint {
    return (assets * (this.totalShares + VIRTUAL_SHARES)) / (this.recordedAssets + VIRTUAL_ASSETS);
  }

  private toSharesUp(assets: bigint): bigint {
    const num = assets * (this.totalShares + VIRTUAL_SHARES);
    const den = this.recordedAssets + VIRTUAL_ASSETS;
    return (num + den - 1n) / den;
  }

  async newAccount(label: Label): Promise<string> {
    this.calls.push(`newAccount:${label}`);
    const key = `G${label.toUpperCase().padEnd(55, "X")}`;
    this.keys.set(label, key);
    return key;
  }

  async setClawbackFlags(issuer: string): Promise<TxResult> {
    this.calls.push("setClawbackFlags");
    this.issuer = issuer;
    return this.tx();
  }

  async issuerFlags(_issuer: string): Promise<{ revocable: boolean; clawback: boolean }> {
    this.calls.push("issuerFlags");
    return this.options.flags ?? { revocable: true, clawback: true };
  }

  async deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }> {
    this.calls.push("deploySac");
    if (!this.issuer) throw new ChainError({ kind: "order", message: "flags not set" });
    this.sac = `C${"SAC".padEnd(55, "X")}`;
    this.balances.set(issuer, 0n);
    return { sac: this.sac, tx: this.tx() };
  }

  async trust(_holder: string): Promise<TxResult> {
    this.calls.push("trust");
    this.requireSac();
    return this.tx();
  }

  async pay(to: string, amount: bigint): Promise<TxResult> {
    this.calls.push("pay");
    this.requireSac();
    this.balances.set(to, this.bal(to) + amount);
    return this.tx();
  }

  async deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }> {
    this.calls.push("deployVault");
    this.requireSac();
    this.vault = `C${"VAULT".padEnd(55, "X")}`;
    return { vault: this.vault, uploadTx: this.tx(), deployTx: this.tx() };
  }

  async deposit(from: string, amount: bigint): Promise<TxResult> {
    this.calls.push("deposit");
    const vault = this.requireVault();
    const events: ContractEvent[] = [];
    this.sync(events);
    const minted = this.toSharesDown(amount);
    if (minted <= 0n) throw new ChainError({ kind: "vault", code: 2, message: "ZeroShares" });
    this.move(from, vault, amount);
    this.shares.set(from, (this.shares.get(from) ?? 0n) + minted);
    this.totalShares += minted;
    this.recordedAssets += amount;
    events.push({ contractId: vault, topics: ["deposited", from], data: { amount: amount.toString(), shares: minted.toString() } });
    return this.tx(events, minted);
  }

  async withdraw(owner: string, shares: bigint): Promise<TxResult> {
    this.calls.push("withdraw");
    const vault = this.requireVault();
    const events: ContractEvent[] = [];
    this.sync(events);
    const held = this.shares.get(owner) ?? 0n;
    if (shares > held) throw new ChainError({ kind: "vault", code: 3, message: "InsufficientShares" });
    const paid = this.toAssetsDown(shares);
    if (paid <= 0n) throw new ChainError({ kind: "vault", code: 2, message: "ZeroShares" });
    this.move(vault, owner, paid);
    this.shares.set(owner, held - shares);
    this.totalShares -= shares;
    this.recordedAssets -= paid;
    events.push({ contractId: vault, topics: ["withdrawn", owner], data: { shares: shares.toString(), amount: paid.toString() } });
    return this.tx(events, paid);
  }

  async clawbackHolder(user: string, amount: bigint): Promise<TxResult> {
    this.calls.push("clawbackHolder");
    if (this.options.clawbackHolderError) throw this.options.clawbackHolderError;
    const vault = this.requireVault();
    const events: ContractEvent[] = [];
    this.sync(events);
    const held = this.shares.get(user) ?? 0n;
    const position = this.toAssetsDown(held);
    if (position <= 0n) throw new ChainError({ kind: "vault", code: 4, message: "NothingToClaw" });
    const resolved = amount === 0n ? position : amount;
    if (resolved > position) throw new ChainError({ kind: "vault", code: 5, message: "ExceedsPosition" });
    const burned = this.toSharesUp(resolved) < held ? this.toSharesUp(resolved) : held;
    this.burn(vault, resolved);
    this.shares.set(user, held - burned);
    this.totalShares -= burned;
    this.recordedAssets -= resolved;
    events.push({
      contractId: vault,
      topics: ["targeted_clawback", user],
      data: { amount: resolved.toString(), shares_burned: burned.toString() },
    });
    return this.tx(events, resolved);
  }

  async sacClawback(from: string, amount: bigint): Promise<TxResult> {
    this.calls.push("sacClawback");
    this.requireSac();
    this.burn(from, amount);
    return this.tx();
  }

  async reconcile(): Promise<TxResult> {
    this.calls.push("reconcile");
    this.requireVault();
    const before = this.recordedAssets;
    const events: ContractEvent[] = [];
    this.sync(events);
    const loss = before > this.recordedAssets ? before - this.recordedAssets : 0n;
    return this.tx(events, loss);
  }

  async sharesOf(user: string): Promise<bigint> {
    return this.shares.get(user) ?? 0n;
  }

  async assetsOf(user: string): Promise<bigint> {
    this.requireVault();
    const live = this.bal(this.vault as string);
    const shares = this.shares.get(user) ?? 0n;
    return (shares * (live + VIRTUAL_ASSETS)) / (this.totalShares + VIRTUAL_SHARES);
  }

  async balance(holder: string): Promise<bigint> {
    return this.bal(holder);
  }
}
