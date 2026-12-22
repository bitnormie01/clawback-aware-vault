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
