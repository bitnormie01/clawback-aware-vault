// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - export interface Config { rpcUrl: string; horizonUrl: string; passphrase: string; repoRoot: string; wasmPath: string; recordPath: string; pollLimit: number; pollIntervalMs: number }
// - export function loadConfig(env: Record<string, string | undefined> = process.env, repoRoot: string = REPO_ROOT): Config
// - export interface Chain { newAccount(label: Label): Promise<string>; setClawbackFlags(issuer: string): Promise<TxResult>; issuerFlags(issuer: string): Promise<{ revocable: boolean; clawback: boolean }>; deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }>; trust(holder: string): Promise<TxResult>; pay(to: string, amount: bigint): Promise<TxResult>; deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }>; deposit(from: string, amount: bigint): Promise<TxResult>; withdraw(owner: string, shares: bigint): Promise<TxResult>; clawbackHolder(user: string, amount: bigint): Promise<TxResult>; sacClawback(from: string, amount: bigint): Promise<TxResult>; reconcile(): Promise<TxResult>; sharesOf(user: string): Promise<bigint>; assetsOf(user: string): Promise<bigint>; balance(holder: string): Promise<bigint> }
// - export class DemoStop extends Error { readonly step: string; readonly reason: string; readonly hint?: string; constructor(step: string, reason: string, hint?: string) }
// - export function stopFrom(step: string, err: unknown): DemoStop
// - export interface RunRecord { network: "testnet"; startedAt: string; finishedAt?: string; status: "running" | "complete" | "stopped"; stoppedAt?: { step: string; reason: string; hint?: string }; accounts: { issuer?: string; A?: string; B?: string }; contracts: { sac?: string; vault?: string }; steps: { name: string; txHash?: string; returnValue?: string; events?: ContractEvent[] }[]; figures: { label: string; A: Position; B: Position }[]; checks: { name: string; expected: string; actual: string; pass: boolean }[] }
// - export function newRecord(now: Date): RunRecord
// - export async function writeRecord(path: string, record: RunRecord): Promise<void>
// - export function stepLine(step: { name: string; txHash?: string }, horizonUrl: string): string
// - export function figuresTable(record: RunRecord): string
// - export async function runScenario(chain: Chain, record: RunRecord, onStep: (step: StepEntry) => void = () => {}): Promise<void>
// - export type StepEntry = RunRecord["steps"][number];
// - export class FakeChain implements Chain { constructor(options: FakeOptions = {}) }
// - export interface FakeOptions { flags?: { revocable: boolean; clawback: boolean }; clawbackHolderError?: ChainError }
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { ChainError } from "../src/errors.js";
import { run } from "../src/main.js";
import type { RunRecord } from "../src/record.js";
import { FakeChain } from "./fakeChain.js";

async function configIn(): Promise<ReturnType<typeof loadConfig>> {
  const dir = await mkdtemp(join(tmpdir(), "cav-demo-"));
  return loadConfig({ RECORD_PATH: "out/record.json" }, dir);
}

describe("run", () => {
  it("writes a complete record with no secret keys and returns 0", async () => {
    const config = await configIn();
    const lines: string[] = [];
    const code = await run(new FakeChain(), config, (l) => lines.push(l));
    expect(code).toBe(0);
    const text = await readFile(config.recordPath, "utf8");
    const record = JSON.parse(text) as RunRecord;
    expect(record.status).toBe("complete");
    expect(record.network).toBe("testnet");
    expect(typeof record.finishedAt).toBe("string");
    expect(record.checks.filter((c) => c.pass)).toHaveLength(9);
    expect(text).not.toMatch(/S[A-Z2-7]{55}/);
    expect(lines.some((l) => l.includes("/transactions/"))).toBe(true);
  });

  it("writes a stopped record and returns 1 when the vault refuses", async () => {
    const config = await configIn();
    const chain = new FakeChain({ clawbackHolderError: new ChainError({ kind: "vault", code: 5, message: "simulation failed" }) });
    const code = await run(chain, config, () => {});
    expect(code).toBe(1);
    const record = JSON.parse(await readFile(config.recordPath, "utf8")) as RunRecord;
    expect(record.status).toBe("stopped");
    expect(record.stoppedAt).toEqual({ step: "clawback_holder_A", reason: "ExceedsPosition" });
  });
});
