import { describe, expect, it } from "vitest";
import { fundAccount, newKeypair } from "../src/accounts.js";

const noSleep = async (): Promise<void> => {};
const holder = newKeypair().publicKey();

describe("accounts", () => {
  it("newKeypair returns a fresh G key each time", () => {
    const a = newKeypair();
    expect(a.publicKey()).toMatch(/^G[A-Z2-7]{55}$/);
    expect(newKeypair().publicKey()).not.toBe(a.publicKey());
  });

  it("fundAccount retries once and then succeeds", async () => {
    let calls = 0;
    await fundAccount({ fundAddress: async () => { calls += 1; if (calls === 1) throw new Error("busy"); } }, holder, noSleep);
    expect(calls).toBe(2);
  });

  it("fundAccount throws kind fund with a Lab hint after two failures", async () => {
    const funder = { fundAddress: async () => { throw new Error("down"); } };
    await expect(fundAccount(funder, holder, noSleep)).rejects.toMatchObject({ kind: "fund", hint: expect.stringContaining("lab.stellar.org") });
  });
});
