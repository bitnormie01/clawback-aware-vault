// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - export type Label = "issuer" | "A" | "B";
// - export interface ContractEvent { contractId: string; topics: string[]; data: Record<string, string> }
// - export interface TxResult { hash: string; returnValue?: bigint; events: ContractEvent[] }
// - export interface Chain { newAccount(label: Label): Promise<string>; setClawbackFlags(issuer: string): Promise<TxResult>; issuerFlags(issuer: string): Promise<{ revocable: boolean; clawback: boolean }>; deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }>; trust(holder: string): Promise<TxResult>; pay(to: string, amount: bigint): Promise<TxResult>; deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }>; deposit(from: string, amount: bigint): Promise<TxResult>; withdraw(owner: string, shares: bigint): Promise<TxResult>; clawbackHolder(user: string, amount: bigint): Promise<TxResult>; sacClawback(from: string, amount: bigint): Promise<TxResult>; reconcile(): Promise<TxResult>; sharesOf(user: string): Promise<bigint>; assetsOf(user: string): Promise<bigint>; balance(holder: string): Promise<bigint> }
// - export type ChainErrorKind = "vault" | "sac" | "tx" | "fund" | "order";
// - export class ChainError extends Error { readonly kind: ChainErrorKind; readonly code?: number; readonly hash?: string; readonly hint?: string; constructor(init: ChainErrorInit) }
// - export interface ChainErrorInit { kind: ChainErrorKind; message: string; code?: number; hash?: string; hint?: string }
// - export class DemoStop extends Error { readonly step: string; readonly reason: string; readonly hint?: string; constructor(step: string, reason: string, hint?: string) }
// - export function stopFrom(step: string, err: unknown): DemoStop
// - export interface RunRecord { network: "testnet"; startedAt: string; finishedAt?: string; status: "running" | "complete" | "stopped"; stoppedAt?: { step: string; reason: string; hint?: string }; accounts: { issuer?: string; A?: string; B?: string }; contracts: { sac?: string; vault?: string }; steps: { name: string; txHash?: string; returnValue?: string; events?: ContractEvent[] }[]; figures: { label: string; A: Position; B: Position }[]; checks: { name: string; expected: string; actual: string; pass: boolean }[] }
// - export function newRecord(now: Date): RunRecord
import { describe, expect, it } from "vitest";
import { ChainError } from "../src/errors.js";
import { newRecord } from "../src/record.js";
import { STEP_NAMES, runScenario } from "../src/scenario.js";
import { FakeChain } from "./fakeChain.js";

const NOW = new Date("2026-12-17T00:00:00.000Z");

describe("runScenario", () => {
  it("runs every step in order with nine passing checks", async () => {
    const record = newRecord(NOW);
    await runScenario(new FakeChain(), record);
    expect(record.steps.map((s) => s.name)).toEqual([...STEP_NAMES]);
    expect(record.checks).toHaveLength(9);
    expect(record.checks.every((c) => c.pass)).toBe(true);
  });

  it("records the money shot and the fallback figures", async () => {
    const record = newRecord(NOW);
    await runScenario(new FakeChain(), record);
    expect(record.figures.map((f) => f.label)).toEqual([
      "before",
      "after clawback_holder(A, 0)",
      "after unattributed loss of 200",
    ]);
    expect(record.figures[1].A).toEqual({ shares: "0", assets: "0" });
    expect(record.figures[1].B.assets).toBe("10000000000");
    expect(record.figures[2].A.assets).toBe("4000000000");
    expect(record.figures[2].B.assets).toBe("4000000000");
  });

  it("stops at clawback_holder_A when the vault refuses with ExceedsPosition", async () => {
    const record = newRecord(NOW);
    const chain = new FakeChain({
      clawbackHolderError: new ChainError({ kind: "vault", code: 5, message: "simulation failed" }),
    });
    await expect(runScenario(chain, record)).rejects.toMatchObject({
      name: "DemoStop",
      step: "clawback_holder_A",
      reason: "ExceedsPosition",
    });
    expect(record.steps.at(-1)?.name).toBe("deposit_B_1000");
  });

  it("stops at the preflight before deploying the SAC when clawback is missing", async () => {
    const record = newRecord(NOW);
    const chain = new FakeChain({ flags: { revocable: true, clawback: false } });
    await expect(runScenario(chain, record)).rejects.toMatchObject({ step: "preflight_flags" });
    expect(chain.calls).not.toContain("deploySac");
  });

  it("the fake refuses deployVault before deploySac", async () => {
    await expect(new FakeChain().deployVault()).rejects.toMatchObject({ kind: "order" });
  });
});
