// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - export interface Config { rpcUrl: string; horizonUrl: string; passphrase: string; repoRoot: string; wasmPath: string; recordPath: string; pollLimit: number; pollIntervalMs: number }
// - export function loadConfig(env: Record<string, string | undefined> = process.env, repoRoot: string = REPO_ROOT): Config
// - export type Label = "issuer" | "A" | "B";
// - export interface TxResult { hash: string; returnValue?: bigint; events: ContractEvent[] }
// - export interface Chain { newAccount(label: Label): Promise<string>; setClawbackFlags(issuer: string): Promise<TxResult>; issuerFlags(issuer: string): Promise<{ revocable: boolean; clawback: boolean }>; deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }>; trust(holder: string): Promise<TxResult>; pay(to: string, amount: bigint): Promise<TxResult>; deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }>; deposit(from: string, amount: bigint): Promise<TxResult>; withdraw(owner: string, shares: bigint): Promise<TxResult>; clawbackHolder(user: string, amount: bigint): Promise<TxResult>; sacClawback(from: string, amount: bigint): Promise<TxResult>; reconcile(): Promise<TxResult>; sharesOf(user: string): Promise<bigint>; assetsOf(user: string): Promise<bigint>; balance(holder: string): Promise<bigint> }
// - export type ChainErrorKind = "vault" | "sac" | "tx" | "fund" | "order";
// - export class ChainError extends Error { readonly kind: ChainErrorKind; readonly code?: number; readonly hash?: string; readonly hint?: string; constructor(init: ChainErrorInit) }
// - export interface ChainErrorInit { kind: ChainErrorKind; message: string; code?: number; hash?: string; hint?: string }
// - export async function run(chain: Chain, config: Config, print: (line: string) => void = console.log, now: () => Date = () => new Date()): Promise<number>
// - export interface RpcLike { getAccount(address: string): Promise<Account>; simulateTransaction(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse>; sendTransaction(tx: Transaction): Promise<rpc.Api.SendTransactionResponse>; getTransaction(hash: string): Promise<rpc.Api.GetTransactionResponse> }
// - export interface HorizonLike { submitTransaction(tx: Transaction): Promise<{ hash: string }> }
// - export type Sleep = (ms: number) => Promise<void>;
// - export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// - export async function invoke(server: RpcLike, config: Config, signer: Keypair, op: xdr.Operation, target: Target, sleep: Sleep = realSleep): Promise<TxResult>
// - export async function invokeRaw(server: RpcLike, config: Config, signer: Keypair, op: xdr.Operation, target: Target, sleep: Sleep = realSleep): Promise<{ tx: TxResult; retval?: xdr.ScVal }>
// - export async function view(server: RpcLike, config: Config, source: string, op: xdr.Operation, target: Target): Promise<bigint>
// - export async function submitClassic(horizon: HorizonLike, tx: Transaction): Promise<TxResult>
// - export type Target = "vault" | "sac";
// - export interface FunderLike { fundAddress(address: string): Promise<unknown> }
// - export function newKeypair(): Keypair
// - export async function fundAccount(funder: FunderLike, publicKey: string, sleep: Sleep = realSleep): Promise<void>
// - export interface FlagReader { loadAccount(id: string): Promise<{ flags: { auth_revocable: boolean; auth_clawback_enabled: boolean } }> }
// - export async function readIssuerFlags(horizon: FlagReader, issuer: string): Promise<{ revocable: boolean; clawback: boolean }>
// - export function sacId(issuer: string, passphrase: string): string
// - export function setFlagsTx(issuer: Account, passphrase: string): Transaction
// - export function trustTx(holder: Account, issuer: string, passphrase: string): Transaction
// - export function paymentTx(issuer: Account, to: string, units: bigint, passphrase: string): Transaction
// - export function deploySacOp(issuer: string): xdr.Operation
// - export function sacClawbackOp(sac: string, from: string, units: bigint): xdr.Operation
// - export function balanceOp(sac: string, holder: string): xdr.Operation
// - export function wasmHash(wasm: Uint8Array): Uint8Array
// - export function uploadWasmOp(wasm: Uint8Array): xdr.Operation
// - export function deployVaultOp(issuer: string, hash: Uint8Array, sac: string, salt: Uint8Array): xdr.Operation
// - export type VaultFunction = | "deposit" | "withdraw" | "clawback_holder" | "reconcile" | "shares_of" | "assets_of" | "total_shares" | "total_assets";
// - export function vaultCallOp(vault: string, fn: VaultFunction, args: xdr.ScVal[]): xdr.Operation
// - export const addressArg = (a: string): xdr.ScVal => new Address(a).toScVal();
// - export const i128Arg = (n: bigint): xdr.ScVal => nativeToScVal(n, { type: "i128" });
import { Account, Networks, SorobanDataBuilder, type Transaction, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { type TestnetDeps, createTestnetChain } from "../src/testnet.js";

function offlineDeps(): TestnetDeps & { funded: string[]; submitted: Transaction[] } {
  const funded: string[] = [];
  const submitted: Transaction[] = [];
  return {
    funded,
    submitted,
    server: {
      fundAddress: async (address: string) => {
        funded.push(address);
      },
      getAccount: async (address: string) => new Account(address, "1"),
      simulateTransaction: async (): Promise<rpc.Api.SimulateTransactionResponse> => {
        throw new Error("offline");
      },
      sendTransaction: async (): Promise<rpc.Api.SendTransactionResponse> => {
        throw new Error("offline");
      },
      getTransaction: async (): Promise<rpc.Api.GetTransactionResponse> => {
        throw new Error("offline");
      },
    },
    horizon: {
      submitTransaction: async (tx: Transaction) => {
        submitted.push(tx);
        return { hash: "cd".repeat(32) };
      },
      loadAccount: async () => ({
        flags: { auth_revocable: true, auth_clawback_enabled: true },
        balances: [{ asset_type: "native", balance: "10000.0000000" }],
      }),
    },
    sleep: async () => {},
    readWasm: async () => new Uint8Array([0, 97, 115, 109]),
  };
}

describe("createTestnetChain (offline)", () => {
  it("funds new accounts and returns public keys only", async () => {
    const deps = offlineDeps();
    const chain = createTestnetChain(loadConfig({}), deps);
    const issuer = await chain.newAccount("issuer");
    expect(issuer).toMatch(/^G[A-Z2-7]{55}$/);
    expect(deps.funded).toEqual([issuer]);
  });

  it("signs set_flags with the issuer and submits it through Horizon", async () => {
    const deps = offlineDeps();
    const chain = createTestnetChain(loadConfig({}), deps);
    const issuer = await chain.newAccount("issuer");
    const tx = await chain.setClawbackFlags(issuer);
    expect(tx.hash).toBe("cd".repeat(32));
    expect(deps.submitted[0].source).toBe(issuer);
    expect(deps.submitted[0].signatures).toHaveLength(1);
  });

  it("throws kind order when the vault is deployed before the SAC", async () => {
    const chain = createTestnetChain(loadConfig({}), offlineDeps());
    await chain.newAccount("issuer");
    await expect(chain.deployVault()).rejects.toMatchObject({ kind: "order" });
  });

  it("throws kind order for a vault call before the vault exists and for an unknown account", async () => {
    const chain = createTestnetChain(loadConfig({}), offlineDeps());
    const a = await chain.newAccount("A");
    await expect(chain.deposit(a, 1n)).rejects.toMatchObject({ kind: "order" });
    await expect(chain.trust("GUNKNOWN")).rejects.toMatchObject({ kind: "order" });
  });

  it("merges a friendbot account into the issuer when a fee exceeds its balance", async () => {
    const deps = offlineDeps();
    let quote = "100";
    let merged = 0;
    let sent = 0;
    deps.server.simulateTransaction = async () =>
      ({
        _parsed: true,
        id: "1",
        latestLedger: 1,
        events: [],
        minResourceFee: quote,
        transactionData: new SorobanDataBuilder().setResourceFee(quote),
        result: { auth: [], retval: nativeToScVal(0n, { type: "i128" }) },
      }) as rpc.Api.SimulateTransactionSuccessResponse;
    deps.server.sendTransaction = async () => {
      sent += 1;
      if (sent > 1) throw new Error("stop after funding");
      return { status: "PENDING", hash: "ab".repeat(32), latestLedger: 1, latestLedgerCloseTime: 1 };
    };
    deps.server.getTransaction = async () =>
      ({ status: rpc.Api.GetTransactionStatus.SUCCESS, events: { contractEventsXdr: [] } }) as unknown as rpc.Api.GetTransactionResponse;
    deps.horizon.submitTransaction = async (tx: Transaction) => {
      if (tx.operations[0].type === "accountMerge") merged += 1;
      return { hash: "cd".repeat(32) };
    };
    deps.horizon.loadAccount = async () => ({
      flags: { auth_revocable: true, auth_clawback_enabled: true },
      balances: [{ asset_type: "native", balance: `${10_000 * (merged + 1)}.0000000` }],
    });
    const chain = createTestnetChain(loadConfig({}), deps);
    const issuer = await chain.newAccount("issuer");
    await chain.deploySac(issuer);

    quote = "150000000000"; // 15,000 XLM, 16,500 with headroom
    await expect(chain.deployVault()).rejects.toThrow("stop after funding");
    expect(merged).toBe(1);
    expect(deps.funded).toHaveLength(2);
  });
});
