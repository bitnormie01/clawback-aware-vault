import type { RunRecord } from "./record.js";

/** The asset has 7 decimals: 1 token = 10,000,000 units. */
export const UNITS_PER_TOKEN = 10_000_000n;

/** Units to tokens, e.g. 10_000_000_000n -> "1000", 15_000_000n -> "1.5". */
export function toTokens(units: bigint | string): string {
  const value = typeof units === "bigint" ? units : BigInt(units);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  const whole = abs / UNITS_PER_TOKEN;
  const fraction = abs % UNITS_PER_TOKEN;
  if (fraction === 0n) {
    return `${sign}${whole}`;
  }
  const digits = fraction.toString().padStart(7, "0").replace(/0+$/, "");
  return `${sign}${whole}.${digits}`;
}

/** Horizon's page for one transaction (Horizon "retrieve a transaction"). */
export function txLink(horizonUrl: string, hash: string): string {
  return `${horizonUrl.replace(/\/+$/, "")}/transactions/${hash}`;
}

export function stepLine(step: { name: string; txHash?: string }, horizonUrl: string): string {
  return step.txHash ? `ok  ${step.name}  ${txLink(horizonUrl, step.txHash)}` : `ok  ${step.name}`;
}

/** The before and after table, in whole tokens. */
export function figuresTable(record: RunRecord): string {
  const header = ["stage", "A shares", "A tokens", "B shares", "B tokens"];
  const rows = record.figures.map((f) => [f.label, f.A.shares, toTokens(f.A.assets), f.B.shares, toTokens(f.B.assets)]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join("  ").trimEnd();
  return [line(header), ...rows.map(line)].join("\n");
}
