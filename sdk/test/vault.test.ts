import { Keypair, StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { hexToBytes } from "../src/setup.js";
import { vaultKeys } from "../src/ttl.js";
import { depositOp, parseAssetName, redeemOp, toLoss } from "../src/vault.js";

const vault = StrKey.encodeContract(new Uint8Array(32).fill(1));
const alice = Keypair.random().publicKey();
const bob = Keypair.random().publicKey();

function call(operation: xdr.Operation): { method: string; args: unknown[] } {
  const body = operation.body;
  if (body.type !== "invokeHostFunction") throw new Error("not a contract call");
  const fn = body.invokeHostFunctionOp.hostFunction;
  if (fn.type !== "hostFunctionTypeInvokeContract") throw new Error("not a contract call");
  return {
    method: String(fn.invokeContract.functionName),
    args: fn.invokeContract.args.map((a) => scValToNative(a) as unknown),
  };
}

describe("vault calls", () => {
  it("builds SEP-56 deposit as assets, receiver, from, operator", () => {
    expect(call(depositOp(vault, alice, 5n))).toEqual({ method: "deposit", args: [5n, alice, alice, alice] });
  });

  it("builds SEP-56 redeem as shares, receiver, owner, operator", () => {
    expect(call(redeemOp(vault, alice, 7n, bob))).toEqual({ method: "redeem", args: [7n, bob, alice, alice] });
  });

  it("reads the asset from the asset contract's name", () => {
    expect(parseAssetName(`CAV:${alice}`).getIssuer()).toBe(alice);
    expect(() => parseAssetName("native")).toThrow(/issued/);
  });

  it("maps a raw loss entry, with and without a named holder", () => {
    const raw = { seq: 0, ledger: 5, timestamp: 9n, amount: 1n, shares_burned: 2n, assets_before: 3n, shares_before: 4n };
    expect(toLoss({ ...raw, holder: alice }).holder).toBe(alice);
    expect(toLoss({ ...raw, holder: null })).toMatchObject({ holder: undefined, timestamp: 9 });
  });

  it("lists the ledger entries a vault needs", () => {
    const keys = vaultKeys({ id: vault, sac: vault, wasmHash: "ab".repeat(32), holders: [alice, "junk"], losses: 2 });
    // code, two instances, supply, one valid holder (balance, freeze), two log entries
    expect(keys.map((k) => k.type)).toEqual(["contractCode", ...Array(7).fill("contractData")]);
  });

  it("decodes a hex hash", () => {
    expect(hexToBytes("00ff10")).toEqual(Uint8Array.from([0, 255, 16]));
    expect(() => hexToBytes("abc")).toThrow();
  });
});
