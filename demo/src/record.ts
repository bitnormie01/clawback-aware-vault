import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ContractEvent } from "./chain.js";

export interface Position {
  shares: string;
  assets: string;
}

export interface RunRecord {
  network: "testnet";
  startedAt: string;
  finishedAt?: string;
  status: "running" | "complete" | "stopped";
  stoppedAt?: { step: string; reason: string; hint?: string };
  accounts: { issuer?: string; A?: string; B?: string };
  contracts: { sac?: string; vault?: string };
  steps: { name: string; txHash?: string; returnValue?: string; events?: ContractEvent[] }[];
  figures: { label: string; A: Position; B: Position }[];
  checks: { name: string; expected: string; actual: string; pass: boolean }[];
}

export function newRecord(now: Date): RunRecord {
  return {
    network: "testnet",
    startedAt: now.toISOString(),
    status: "running",
    accounts: {},
    contracts: {},
    steps: [],
    figures: [],
    checks: [],
  };
}

/** Writes the record as pretty JSON, creating the folder if needed. */
export async function writeRecord(path: string, record: RunRecord): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
}
