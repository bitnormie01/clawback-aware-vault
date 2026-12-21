// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - export interface ContractEvent { contractId: string; topics: string[]; data: Record<string, string> }
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { newRecord, writeRecord } from "../src/record.js";
import { figuresTable, stepLine, toTokens, txLink } from "../src/report.js";

describe("record", () => {
  it("starts as running with empty lists", () => {
    const record = newRecord(new Date("2026-12-17T20:00:00Z"));
    expect(record).toEqual({
      network: "testnet",
      startedAt: "2026-12-17T20:00:00.000Z",
      status: "running",
      accounts: {},
      contracts: {},
      steps: [],
      figures: [],
      checks: [],
    });
  });

  it("writes pretty JSON into a new folder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cav-"));
    const path = join(dir, "nested", "record.json");
    const record = newRecord(new Date("2026-12-17T20:00:00Z"));
    await writeRecord(path, record);
    const text = await readFile(path, "utf8");
    expect(text.endsWith("}\n")).toBe(true);
    expect(JSON.parse(text)).toEqual(record);
  });
});

describe("report", () => {
  it("renders whole tokens", () => {
    expect(toTokens(10_000_000_000n)).toBe("1000");
    expect(toTokens("4000000000")).toBe("400");
    expect(toTokens(15_000_000n)).toBe("1.5");
    expect(toTokens(0n)).toBe("0");
  });

  it("links a transaction on Horizon", () => {
    expect(txLink("https://horizon-testnet.stellar.org/", "abc")).toBe("https://horizon-testnet.stellar.org/transactions/abc");
    expect(stepLine({ name: "set_flags", txHash: "abc" }, "https://h.example")).toBe("ok  set_flags  https://h.example/transactions/abc");
    expect(stepLine({ name: "preflight_flags" }, "https://h.example")).toBe("ok  preflight_flags");
  });

  it("prints the figures table", () => {
    const record = newRecord(new Date(0));
    record.figures.push({
      label: "before",
      A: { shares: "10000000000000", assets: "10000000000" },
      B: { shares: "10000000000000", assets: "10000000000" },
    });
    expect(figuresTable(record)).toBe(
      ["stage   A shares        A tokens  B shares        B tokens", "before  10000000000000  1000      10000000000000  1000"].join("\n"),
    );
  });
});
