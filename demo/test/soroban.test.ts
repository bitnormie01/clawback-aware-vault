// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - export interface Config { rpcUrl: string; horizonUrl: string; passphrase: string; repoRoot: string; wasmPath: string; recordPath: string; pollLimit: number; pollIntervalMs: number }
// - export interface ContractEvent { contractId: string; topics: string[]; data: Record<string, string> }
// - export interface TxResult { hash: string; returnValue?: bigint; events: ContractEvent[] }
// - export type ChainErrorKind = "vault" | "sac" | "tx" | "fund" | "order";
// - export class ChainError extends Error { readonly kind: ChainErrorKind; readonly code?: number; readonly hash?: string; readonly hint?: string; constructor(init: ChainErrorInit) }
// - export interface ChainErrorInit { kind: ChainErrorKind; message: string; code?: number; hash?: string; hint?: string }
// - export function sacErrorHint(code: number): string | undefined
import {
  Account,
  Address,
  type FeeBumpTransaction,
  Keypair,
  Networks,
  Operation,
  SorobanDataBuilder,
  StrKey,
  type Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { MAX_ENVELOPE_FEE, classifySimulationError, decodeEvent, returnBigint, sendAndPoll, signAssembled, type RpcLike } from "../src/soroban.js";

const POLL = { pollLimit: 3, pollIntervalMs: 1 };
const noSleep = async (): Promise<void> => {};

function sampleTx(): Transaction {
  const account = new Account(Keypair.random().publicKey(), "1");
  return new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(60)
    .build();
}

function fakeServer(
  sends: rpc.Api.SendTransactionStatus[],
  gets: rpc.Api.GetTransactionStatus[],
): RpcLike & { sent: number; polled: number } {
  const server = {
    sent: 0,
    polled: 0,
    async getAccount(): Promise<Account> {
      return new Account(Keypair.random().publicKey(), "1");
    },
    async simulateTransaction(): Promise<rpc.Api.SimulateTransactionResponse> {
      throw new Error("not used");
    },
    async sendTransaction(): Promise<rpc.Api.SendTransactionResponse> {
      const status = sends[Math.min(server.sent, sends.length - 1)];
      server.sent += 1;
      return { status, hash: "ab".repeat(32), latestLedger: 1, latestLedgerCloseTime: 1 };
    },
    async getTransaction(): Promise<rpc.Api.GetTransactionResponse> {
      const status = gets[Math.min(server.polled, gets.length - 1)];
      server.polled += 1;
      return {
        status,
        latestLedger: 1,
        latestLedgerCloseTime: 1,
        oldestLedger: 1,
        oldestLedgerCloseTime: 1,
        txHash: "ab".repeat(32),
        returnValue: nativeToScVal(7n, { type: "i128" }),
        events: { transactionEventsXdr: [], contractEventsXdr: [] },
      } as unknown as rpc.Api.GetTransactionResponse;
    },
  };
  return server;
}

const S = rpc.Api.GetTransactionStatus;

describe("sendAndPoll", () => {
  it("polls while NOT_FOUND and returns the landed transaction", async () => {
    const server = fakeServer(["PENDING"], [S.NOT_FOUND, S.NOT_FOUND, S.SUCCESS]);
    const landed = await sendAndPoll(server, sampleTx(), POLL, noSleep);
    expect(landed.hash).toBe("ab".repeat(32));
    expect(server.polled).toBe(3);
  });

  it("throws kind tx with the hash when still NOT_FOUND at the poll limit", async () => {
    const server = fakeServer(["PENDING"], [S.NOT_FOUND]);
    await expect(sendAndPoll(server, sampleTx(), POLL, noSleep)).rejects.toMatchObject({ kind: "tx", hash: "ab".repeat(32) });
    expect(server.polled).toBe(3);
  });

  it("throws kind tx when the transaction FAILED", async () => {
    const server = fakeServer(["PENDING"], [S.FAILED]);
    await expect(sendAndPoll(server, sampleTx(), POLL, noSleep)).rejects.toMatchObject({ kind: "tx" });
  });

  it("throws kind tx on ERROR and DUPLICATE", async () => {
    await expect(sendAndPoll(fakeServer(["ERROR"], [S.SUCCESS]), sampleTx(), POLL, noSleep)).rejects.toMatchObject({ kind: "tx" });
    await expect(sendAndPoll(fakeServer(["DUPLICATE"], [S.SUCCESS]), sampleTx(), POLL, noSleep)).rejects.toMatchObject({ kind: "tx" });
  });

  it("retries TRY_AGAIN_LATER once", async () => {
    const ok = fakeServer(["TRY_AGAIN_LATER", "PENDING"], [S.SUCCESS]);
    await expect(sendAndPoll(ok, sampleTx(), POLL, noSleep)).resolves.toMatchObject({ hash: "ab".repeat(32) });
    expect(ok.sent).toBe(2);
    const twice = fakeServer(["TRY_AGAIN_LATER"], [S.SUCCESS]);
    await expect(sendAndPoll(twice, sampleTx(), POLL, noSleep)).rejects.toMatchObject({ kind: "tx" });
    expect(twice.sent).toBe(2);
  });
});

describe("signAssembled", () => {
  const signer = Keypair.random();
  const uploadTx = (): Transaction =>
    new TransactionBuilder(new Account(signer.publicKey(), "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.uploadContractWasm({ wasm: new Uint8Array([0, 97, 115, 109]) }))
      .setTimeout(60)
      .build();
  const simulation = (resourceFee: string): rpc.Api.SimulateTransactionSuccessResponse =>
    ({
      _parsed: true,
      id: "1",
      latestLedger: 1,
      events: [],
      minResourceFee: resourceFee,
      transactionData: new SorobanDataBuilder().setResourceFee(resourceFee),
      result: { auth: [], retval: nativeToScVal(0n, { type: "i128" }) },
    }) as rpc.Api.SimulateTransactionSuccessResponse;
  const resourceFeeOf = (tx: Transaction): bigint => {
    const envelope = tx.toEnvelope();
    if (envelope.type !== "envelopeTypeTx" || envelope.value.tx.ext.type !== "sorobanData") throw new Error("no soroban data");
    return BigInt(envelope.value.tx.ext.value.resourceFee);
  };

  it("sends an ordinary signed transaction while the total fits in uint32", () => {
    const signed = signAssembled(uploadTx(), simulation("5000000"), signer, Networks.TESTNET) as Transaction;
    expect("innerTransaction" in signed).toBe(false);
    expect(signed.fee).toBe("5000100");
    expect(signed.signatures).toHaveLength(1);
  });

  it("wraps a resource fee above uint32 in a signed fee bump with 10% headroom", () => {
    const quoted = 12_503_495_466n;
    const signed = signAssembled(uploadTx(), simulation(quoted.toString()), signer, Networks.TESTNET) as FeeBumpTransaction;
    const inner = signed.innerTransaction;
    const resourceFee = (quoted * 11n) / 10n;
    expect(resourceFee).toBeGreaterThan(MAX_ENVELOPE_FEE);
    expect(resourceFeeOf(inner)).toBe(resourceFee);
    expect(BigInt(inner.fee)).toBeLessThanOrEqual(MAX_ENVELOPE_FEE);
    expect(BigInt(signed.fee)).toBe(resourceFee + 200n);
    expect(signed.feeSource).toBe(signer.publicKey());
    expect(inner.signatures).toHaveLength(1);
    expect(signer.verify(inner.hash(), inner.signatures[0].signature)).toBe(true);
    expect(signer.verify(signed.hash(), signed.signatures[0].signature)).toBe(true);
  });
});

describe("classifySimulationError", () => {
  it("reads a vault code on a vault call", () => {
    expect(classifySimulationError("HostError: Error(Contract, #5)\nmore", "vault")).toMatchObject({ kind: "vault", code: 5 });
  });

  it("treats other codes as SAC errors with the clawback hint for 10", () => {
    const err = classifySimulationError("HostError: Error(Contract, #10)", "vault");
    expect(err).toMatchObject({ kind: "sac", code: 10 });
    expect(err.hint).toContain("clawback");
    expect(classifySimulationError("Error(Contract, #3)", "sac")).toMatchObject({ kind: "sac", code: 3 });
  });

  it("reports a non-contract failure as kind tx", () => {
    expect(classifySimulationError("HostError: Error(Budget, ExceededLimit)", "vault")).toMatchObject({ kind: "tx" });
  });
});

describe("decodeEvent and returnBigint", () => {
  it("decodes topics and map data to strings", () => {
    const user = Keypair.random().publicKey();
    const contract = StrKey.encodeContract(Buffer.alloc(32, 7));
    const event = new xdr.ContractEvent({
      ext: xdr.ExtensionPoint.v0(),
      contractId: (Address.fromString(contract).toScAddress() as xdr.ScAddressContract).contractId,
      type: xdr.ContractEventType.contract,
      body: xdr.ContractEventBody.v0(
        new xdr.ContractEventV0({
          topics: [nativeToScVal("targeted_clawback", { type: "symbol" }), new Address(user).toScVal()],
          data: nativeToScVal(
            { amount: 10_000_000_000n, shares_burned: 10_000_000_000_000n },
            { type: { amount: ["symbol", "i128"], shares_burned: ["symbol", "i128"] } },
          ),
        }),
      ),
    });
    expect(decodeEvent(event)).toEqual({
      contractId: contract,
      topics: ["targeted_clawback", user],
      data: { amount: "10000000000", shares_burned: "10000000000000" },
    });
  });

  it("returns integers as bigint and anything else as undefined", () => {
    expect(returnBigint(nativeToScVal(200n, { type: "i128" }))).toBe(200n);
    expect(returnBigint(nativeToScVal("x", { type: "symbol" }))).toBeUndefined();
    expect(returnBigint(undefined)).toBeUndefined();
  });
});
