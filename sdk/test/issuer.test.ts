import { describe, expect, it } from "vitest";
import { planClawback } from "../src/issuer.js";

const holdings = {
  wallet: 100n,
  trustline: true,
  vaults: [
    { vault: "V1", value: 300n },
    { vault: "V2", value: 50n },
  ],
};

describe("planClawback", () => {
  it("takes everything from the wallet and each vault, after freezing", () => {
    expect(planClawback("H", "all", holdings)).toEqual({
      holder: "H",
      total: 450n,
      shortfall: 0n,
      steps: [
        { kind: "freeze", vault: "V1" },
        { kind: "freeze", vault: "V2" },
        { kind: "freeze-asset" },
        { kind: "wallet", amount: 100n },
        { kind: "vault", vault: "V1", amount: 300n, whole: true },
        { kind: "vault", vault: "V2", amount: 50n, whole: true },
      ],
    });
  });

  it("takes from the wallet first and marks a partial vault clawback", () => {
    expect(planClawback("H", 250n, holdings, { freeze: false, unfreeze: true }).steps).toEqual([
      { kind: "wallet", amount: 100n },
      { kind: "vault", vault: "V1", amount: 150n, whole: false },
      { kind: "unfreeze", vault: "V1" },
      { kind: "unfreeze", vault: "V2" },
      { kind: "unfreeze-asset" },
    ]);
  });

  it("freezes only the vault shares of an account that dropped its trustline", () => {
    const plan = planClawback("H", "all", { wallet: 0n, trustline: false, vaults: [{ vault: "V1", value: 5n }] });
    expect(plan.steps.map((step) => step.kind)).toEqual(["freeze", "vault"]);
  });

  it("reports what it cannot reach", () => {
    const plan = planClawback("H", 500n, holdings);
    expect(plan.total).toBe(450n);
    expect(plan.shortfall).toBe(50n);
  });

  it("refuses a zero amount and an empty account", () => {
    expect(() => planClawback("H", 0n, holdings)).toThrow(/above zero/);
    expect(() => planClawback("H", "all", { wallet: 0n, trustline: false, vaults: [] })).toThrow(/holds none/);
  });
});
