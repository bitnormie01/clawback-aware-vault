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
