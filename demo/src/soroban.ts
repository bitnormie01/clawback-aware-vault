import {
  type Account,
  BASE_FEE,
  type FeeBumpTransaction,
  type Keypair,
  SorobanDataBuilder,
  type Transaction,
  TransactionBuilder,
  humanizeEvents,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import type { ContractEvent, TxResult } from "./chain.js";
import type { Config } from "./config.js";
import { ChainError, sacErrorHint } from "./errors.js";

/** The slice of rpc.Server the demo uses, so tests can pass a fake. */
export interface RpcLike {
  getAccount(address: string): Promise<Account>;
  simulateTransaction(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse>;
  sendTransaction(tx: Transaction | FeeBumpTransaction): Promise<rpc.Api.SendTransactionResponse>;
  getTransaction(hash: string): Promise<rpc.Api.GetTransactionResponse>;
}

/** The slice of Horizon.Server the demo uses. */
export interface HorizonLike {
  submitTransaction(tx: Transaction): Promise<{ hash: string }>;
}

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Which contract a call targets, to tell vault errors from SAC errors. */
export type Target = "vault" | "sac";

const CONTRACT_ERROR = /Error\(Contract, #(\d+)\)/;

/** Maps a simulation error string to a ChainError: vault codes 1..6 on a vault call, else SAC. */
export function classifySimulationError(message: string, target: Target): ChainError {
  const match = CONTRACT_ERROR.exec(message);
  if (!match) {
    return new ChainError({ kind: "tx", message: `simulation failed: ${message.split("\n")[0]}` });
  }
  const code = Number(match[1]);
  if (target === "vault" && code >= 1 && code <= 6) {
    return new ChainError({ kind: "vault", code, message: `vault error ${code}` });
  }
  return new ChainError({ kind: "sac", code, message: `SAC error ${code}`, hint: sacErrorHint(code) });
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value);
}

/** Decodes a contract event: symbols and addresses as strings, integers as decimal strings. */
export function decodeEvent(event: xdr.ContractEvent): ContractEvent {
  const [human] = humanizeEvents([event]);
  const data: Record<string, string> = {};
  if (human.data !== null && typeof human.data === "object" && !Array.isArray(human.data)) {
    for (const [key, value] of Object.entries(human.data as Record<string, unknown>)) {
      data[key] = asString(value);
    }
  } else {
    data.value = asString(human.data);
  }
  return { contractId: human.contractId ?? "", topics: human.topics.map(asString), data };
}

/** An integer return value as bigint; anything else as undefined. */
export function returnBigint(value: xdr.ScVal | undefined): bigint | undefined {
  if (value === undefined) return undefined;
  const native: unknown = scValToNative(value);
  if (typeof native === "bigint") return native;
  if (typeof native === "number") return BigInt(native);
  return undefined;
}

/**
 * Sends a signed transaction and polls until it lands.
 * PENDING: poll while NOT_FOUND, up to config.pollLimit. ERROR or DUPLICATE: throw.
 * TRY_AGAIN_LATER: retry once after 2 s, then throw.
 */
export async function sendAndPoll(server: RpcLike, tx: Transaction | FeeBumpTransaction, config: Pick<Config, "pollLimit" | "pollIntervalMs">, sleep: Sleep = realSleep): Promise<rpc.Api.GetSuccessfulTransactionResponse & { hash: string }> {
  let sent = await server.sendTransaction(tx);
  if (sent.status === "TRY_AGAIN_LATER") {
    await sleep(2_000);
    sent = await server.sendTransaction(tx);
  }
  if (sent.status !== "PENDING") {
    throw new ChainError({ kind: "tx", hash: sent.hash, message: `sendTransaction returned ${sent.status}` });
  }
  for (let poll = 0; poll < config.pollLimit; poll += 1) {
    const got = await server.getTransaction(sent.hash);
    if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { ...got, hash: sent.hash };
    }
    if (got.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new ChainError({ kind: "tx", hash: sent.hash, message: "transaction failed on chain" });
    }
    await sleep(config.pollIntervalMs);
  }
  throw new ChainError({ kind: "tx", hash: sent.hash, message: `not found after ${config.pollLimit} polls` });
}

async function build(server: RpcLike, config: Config, source: string, op: xdr.Operation): Promise<Transaction> {
  const account = await server.getAccount(source);
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: config.passphrase })
    .addOperation(op)
    .setTimeout(60)
    .build();
}

/** The largest fee an ordinary transaction envelope can declare (uint32 stroops). */
export const MAX_ENVELOPE_FEE = 4_294_967_295n;

/**
 * Applies a simulation to `tx` and signs it with `signer` (the source account).
 *
 * A Soroban resource fee can exceed the uint32 envelope fee: on a busy network the rent
 * for new contract code alone can cost thousands of XLM. Since protocol 23 such a
 * transaction is sent inside a fee bump, whose fee is int64 and whose inner transaction
 * may declare more resource fee than its own `fee`. `signer` pays both. That path adds
 * 10% to the resource fee, because the rent price can move between simulation and
 * inclusion; the unused refundable part is returned.
 */
export function signAssembled(
  tx: Transaction,
  sim: rpc.Api.SimulateTransactionSuccessResponse,
  signer: Keypair,
  passphrase: string,
): Transaction | FeeBumpTransaction {
  if (BigInt(tx.fee) + BigInt(sim.minResourceFee) <= MAX_ENVELOPE_FEE) {
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(signer);
    return prepared;
  }
  const data = sim.transactionData.build();
  const resourceFee = (BigInt(data.resourceFee) * 11n) / 10n;
  // the SDK builder refuses a total above uint32, so assemble with 0 and write the real fee after
  const withoutFee = { ...sim, minResourceFee: "0", transactionData: new SorobanDataBuilder(data).setResourceFee(0) };
  const envelope = rpc.assembleTransaction(tx, withoutFee).build().toEnvelope();
  if (envelope.type !== "envelopeTypeTx") throw new ChainError({ kind: "tx", message: "unexpected envelope type" });
  const full = new SorobanDataBuilder(data).setResourceFee(resourceFee.toString()).build();
  Object.assign(envelope.value.tx, { ext: xdr.TransactionExt.sorobanData(full) });
  const inner = TransactionBuilder.fromXdr(envelope, passphrase) as Transaction;
  inner.sign(signer);
  const bumped = TransactionBuilder.buildFeeBumpTransaction(signer, BASE_FEE, inner, passphrase);
  bumped.sign(signer);
  return bumped;
}

/**
 * Simulates, assembles, signs with `signer` (the source account), sends and polls.
 * Returns the result and the raw return value (used to read a deployed contract's address).
 */
export async function invokeRaw(
  server: RpcLike,
  config: Config,
  signer: Keypair,
  op: xdr.Operation,
  target: Target,
  sleep: Sleep = realSleep,
  beforeFeeBump?: (fee: bigint) => Promise<void>,
): Promise<{ tx: TxResult; retval?: xdr.ScVal }> {
  const tx = await build(server, config, signer.publicKey(), op);
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw classifySimulationError(sim.error, target);
  }
  const prepared = signAssembled(tx, sim, signer, config.passphrase);
  if ("innerTransaction" in prepared) await beforeFeeBump?.(BigInt(prepared.fee));
  const landed = await sendAndPoll(server, prepared, config, sleep);
  return {
    tx: {
      hash: landed.hash,
      returnValue: returnBigint(landed.returnValue),
      events: landed.events.contractEventsXdr.flat().map(decodeEvent),
    },
    retval: landed.returnValue,
  };
}

/** invokeRaw without the raw return value. */
export async function invoke(server: RpcLike, config: Config, signer: Keypair, op: xdr.Operation, target: Target, sleep: Sleep = realSleep): Promise<TxResult> {
  return (await invokeRaw(server, config, signer, op, target, sleep)).tx;
}

/** Simulates a read-only call with `source` as the source account and returns its integer result. */
export async function view(server: RpcLike, config: Config, source: string, op: xdr.Operation, target: Target): Promise<bigint> {
  const tx = await build(server, config, source, op);
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw classifySimulationError(sim.error, target);
  }
  const value = returnBigint(sim.result?.retval);
  if (value === undefined) {
    throw new ChainError({ kind: "tx", message: "view returned no integer" });
  }
  return value;
}

/** Submits a classic transaction through Horizon, which returns once it is in a ledger. */
export async function submitClassic(horizon: HorizonLike, tx: Transaction): Promise<TxResult> {
  try {
    const res = await horizon.submitTransaction(tx);
    return { hash: res.hash, events: [] };
  } catch (err) {
    const codes = (err as { response?: { data?: { extras?: { result_codes?: unknown } } } }).response?.data?.extras
      ?.result_codes;
    throw new ChainError({
      kind: "tx",
      hash: Buffer.from(tx.hash()).toString("hex"),
      message: codes === undefined ? `Horizon rejected the transaction: ${String(err)}` : `Horizon result codes ${JSON.stringify(codes)}`,
    });
  }
}
