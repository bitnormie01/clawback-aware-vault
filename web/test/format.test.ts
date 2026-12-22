import { describe, expect, it } from "vitest";
import { describeLoss, short } from "../src/lib/format.js";

const base = { seq: 0, ledger: 1, timestamp: 0, sharesBurned: 0n, assetsBefore: 20_000_000_000n, sharesBefore: 1n };

describe("describeLoss", () => {
  it("charges only the named depositor", () => {
    const loss = { ...base, holder: "ALICE", amount: 10_000_000_000n };
    expect(describeLoss(loss, "ALICE", "CAV")).toMatchObject({
      forViewer: "charged",
      others: "nothing",
      ifShared: "50%",
      amount: "1,000 CAV",
    });
    expect(describeLoss(loss, "BOB", "CAV").forViewer).toBe("untouched");
  });

  it("shares a loss that names nobody", () => {
    const view = describeLoss({ ...base, amount: 4_000_000_000n }, "BOB", "CAV");
    expect(view).toMatchObject({ forViewer: "shared", others: "20% of their position", holder: undefined });
  });
});

describe("short", () => {
  it("keeps both ends of an address", () => {
    expect(short("GABCDEFGHWXYZ")).toBe("GABC…WXYZ");
  });
});
