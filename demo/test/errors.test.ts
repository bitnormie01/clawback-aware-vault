import { describe, expect, it } from "vitest";
import { ChainError, DemoStop, sacErrorHint, stopFrom, vaultErrorName } from "../src/errors.js";

describe("vaultErrorName", () => {
  it("maps the vault's six codes", () => {
    expect([1, 2, 3, 4, 5, 6].map(vaultErrorName)).toEqual([
      "AmountNotPositive",
      "ZeroShares",
      "InsufficientShares",
      "NothingToClaw",
      "ExceedsPosition",
      "MathOverflow",
    ]);
  });

  it("names unknown codes", () => {
    expect(vaultErrorName(42)).toBe("Unknown(42)");
  });
});

describe("sacErrorHint", () => {
  it("explains SAC error 10", () => {
    expect(sacErrorHint(10)).toContain("clawback was enabled after the vault's balance existed");
  });

  it("has no hint for other codes", () => {
    expect(sacErrorHint(3)).toBeUndefined();
  });
});

describe("stopFrom", () => {
  it("names the vault error", () => {
    const stop = stopFrom("clawback_holder_A", new ChainError({ kind: "vault", code: 5, message: "Error(Contract, #5)" }));
    expect(stop).toBeInstanceOf(DemoStop);
    expect(stop.step).toBe("clawback_holder_A");
    expect(stop.reason).toBe("ExceedsPosition");
  });

  it("adds the SAC hint", () => {
    const stop = stopFrom("clawback_holder_A", new ChainError({ kind: "sac", code: 10, message: "Error(Contract, #10)" }));
    expect(stop.reason).toBe("SAC error 10");
    expect(stop.hint).toBe(sacErrorHint(10));
  });

  it("keeps the hash of a failed transaction", () => {
    const stop = stopFrom("deposit_A_1000", new ChainError({ kind: "tx", hash: "abc", message: "FAILED" }));
    expect(stop.reason).toBe("transaction abc failed: FAILED");
  });

  it("passes a DemoStop through and wraps anything else", () => {
    const original = new DemoStop("x", "y");
    expect(stopFrom("z", original)).toBe(original);
    expect(stopFrom("z", new Error("boom")).reason).toBe("boom");
  });
});
