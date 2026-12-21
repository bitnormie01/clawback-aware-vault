// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - pub fn __constructor(env: Env, asset: Address, issuer: Address)
// - pub fn shares_of(env: Env, user: Address) -> i128
// - pub fn reconcile(env: Env) -> i128
// - pub fn assets_of(env: Env, user: Address) -> Result<i128, VaultError>
// - pub fn total_assets(env: Env) -> i128
// - pub fn deposit(env: Env, from: Address, amount: i128) -> Result<i128, VaultError>
// - pub fn withdraw(env: Env, owner: Address, shares: i128) -> Result<i128, VaultError>
// - pub fn clawback_holder(env: Env, user: Address, amount: i128) -> Result<i128, VaultError>
// - export const UNITS_PER_TOKEN = 10_000_000n;
import { Account, Asset, Keypair, Networks, StrKey, scValToNative } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  balanceOp,
  cavAsset,
  deploySacOp,
  paymentTx,
  readIssuerFlags,
  sacClawbackOp,
  sacId,
  setFlagsTx,
  trustTx,
  unitsToAmount,
} from "../src/asset.js";
import { deployVaultOp, i128Arg, uploadWasmOp, vaultCallOp, wasmHash } from "../src/vault.js";

const issuer = Keypair.random().publicKey();
const holder = Keypair.random().publicKey();
const contract = StrKey.encodeContract(Buffer.alloc(32, 3));

describe("asset builders", () => {
  it("converts units to a 7-decimal amount", () => {
    expect(unitsToAmount(10_000_000_000n)).toBe("1000.0000000");
    expect(unitsToAmount(15_000_000n)).toBe("1.5000000");
  });

  it("sets AUTH_REVOCABLE and AUTH_CLAWBACK_ENABLED (2 | 8)", () => {
    const tx = setFlagsTx(new Account(issuer, "1"), Networks.TESTNET);
    expect(tx.operations[0]).toMatchObject({ type: "setOptions", setFlags: 10 });
  });

  it("builds trust and payment for the CAV asset", () => {
    const trust = trustTx(new Account(holder, "1"), issuer, Networks.TESTNET);
    expect(trust.operations[0]).toMatchObject({ type: "changeTrust" });
    const pay = paymentTx(new Account(issuer, "1"), holder, 10_000_000_000n, Networks.TESTNET);
    expect(pay.operations[0]).toMatchObject({ type: "payment", destination: holder, amount: "1000.0000000" });
  });

  it("derives the SAC ID from the asset and network", () => {
    expect(sacId(issuer, Networks.TESTNET)).toBe(new Asset("CAV", issuer).contractId(Networks.TESTNET));
    expect(cavAsset(issuer).getCode()).toBe("CAV");
  });

  it("builds SAC deploy, clawback and balance operations", () => {
    expect(deploySacOp(issuer)).toBeDefined();
    expect(sacClawbackOp(contract, contract, 2_000_000_000n)).toBeDefined();
    expect(balanceOp(contract, holder)).toBeDefined();
  });

  it("reads issuer flags from Horizon's account record", async () => {
    const horizon = { loadAccount: async () => ({ flags: { auth_revocable: true, auth_clawback_enabled: false } }) };
    expect(await readIssuerFlags(horizon, issuer)).toEqual({ revocable: true, clawback: false });
  });
});

describe("vault builders", () => {
  it("hashes the wasm with sha256", () => {
    expect(Buffer.from(wasmHash(new Uint8Array([1, 2, 3]))).toString("hex")).toBe(
      "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81",
    );
  });

  it("builds upload, deploy and call operations", () => {
    expect(uploadWasmOp(new Uint8Array([0, 97, 115, 109]))).toBeDefined();
    expect(deployVaultOp(issuer, new Uint8Array(32), contract, new Uint8Array(32))).toBeDefined();
    expect(vaultCallOp(contract, "deposit", [i128Arg(5n)])).toBeDefined();
    expect(scValToNative(i128Arg(5n))).toBe(5n);
  });
});
