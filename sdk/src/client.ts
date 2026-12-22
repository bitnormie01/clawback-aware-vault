import {
  Account,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
  rpc,
  scValToNative,
  type Transaction,
  type xdr,
} from "@stellar/stellar-sdk";
import { VaultError, explainFailure } from "./errors.js";
import { type Network, TESTNET } from "./network.js";
import type { Signer } from "./signer.js";

export interface Sent {
  hash: string;
  /** The contract call's return value, decoded; undefined for classic transactions. */
  returned?: unknown;
}

/** Stroops offered per operation. Testnet often rejects the 100-stroop minimum when busy. */
const INCLUSION_FEE = "10000";
const TIMEOUT_SECONDS = 180;
const POLLS = 60;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The network calls the vault needs: read a contract, send a signed transaction. */
export class Chain {
  readonly network: Network;
  readonly server: rpc.Server;
  readonly horizon: Horizon.Server;

  /** `server` is replaceable so tests can run without a network. */
  constructor(network: Network = TESTNET, server: rpc.Server = new rpc.Server(network.rpcUrl)) {
    this.network = network;
    this.server = server;
    this.horizon = new Horizon.Server(network.horizonUrl);
  }

  /** Funds a Testnet account from friendbot; an account that exists is left as it is. */
  async fund(address: string): Promise<void> {
    try {
      await this.server.fundAddress(address);
    } catch (err) {
      const exists = await this.server.getAccount(address).then(
        () => true,
        () => false,
      );
      if (!exists) throw new VaultError(`Friendbot could not fund the account: ${String(err)}`);
    }
  }

  /** Simulates a read-only call. Needs no account or signature. */
  async read(operation: xdr.Operation): Promise<unknown> {
    const source = new Account(Keypair.random().publicKey(), "0");
    const tx = this.build(source, [operation]);
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw explainFailure(sim.error);
    const value = sim.result?.retval;
    return value === undefined ? undefined : scValToNative(value);
  }

  /**
   * Builds, signs and sends one transaction, then waits for it. `signer` is the source
   * account; `cosigners` are the sources of operations that name another account.
   * A contract call is simulated first, and an archived entry is restored on the way.
   */
  async send(
    signer: Signer,
    operations: xdr.Operation[],
    cosigners: Signer[] = [],
    footprint?: xdr.SorobanTransactionData,
  ): Promise<Sent> {
    const account = await this.server.getAccount(signer.address);
    let tx = this.build(account, operations, footprint);
    if (isSorobanTx(tx)) {
      let sim = await this.server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) throw explainFailure(sim.error);
      if (rpc.Api.isSimulationRestore(sim)) {
        await this.restore(signer, sim.restorePreamble);
        tx = this.build(await this.server.getAccount(signer.address), operations, footprint);
        sim = await this.server.simulateTransaction(tx);
        if (rpc.Api.isSimulationError(sim)) throw explainFailure(sim.error);
      }
      tx = rpc.assembleTransaction(tx, sim).build();
    }
    return this.submit(tx, [signer, ...cosigners]);
  }

  private build(source: Account, operations: xdr.Operation[], footprint?: xdr.SorobanTransactionData): Transaction {
    const builder = new TransactionBuilder(source, { fee: INCLUSION_FEE, networkPassphrase: this.network.passphrase });
    if (footprint) builder.setSorobanData(footprint);
    for (const operation of operations) builder.addOperation(operation);
    return builder.setTimeout(TIMEOUT_SECONDS).build();
  }

  private async restore(signer: Signer, preamble: rpc.Api.SimulateTransactionRestoreResponse["restorePreamble"]) {
    const account = await this.server.getAccount(signer.address);
    const tx = new TransactionBuilder(account, {
      fee: (BigInt(INCLUSION_FEE) + BigInt(preamble.minResourceFee)).toString(),
      networkPassphrase: this.network.passphrase,
    })
      .setSorobanData(preamble.transactionData.build())
      .addOperation(Operation.restoreFootprint({}))
      .setTimeout(TIMEOUT_SECONDS)
      .build();
    await this.submit(tx, [signer]);
  }

  private async submit(tx: Transaction, signers: Signer[]): Promise<Sent> {
    let envelope = tx.toXdr();
    for (const signer of signers) envelope = await signer.sign(envelope, this.network.passphrase);
    const signed = TransactionBuilder.fromXdr(envelope, this.network.passphrase);

    let sent = await this.server.sendTransaction(signed);
    for (let retry = 0; sent.status === "TRY_AGAIN_LATER" && retry < 5; retry += 1) {
      await sleep(2_000);
      sent = await this.server.sendTransaction(signed);
    }
    if (sent.status !== "PENDING") {
      const code = sent.errorResult?.result.type ?? sent.status;
      throw new VaultError(`The network rejected the transaction (${code}).`, { hash: sent.hash });
    }
    for (let poll = 0; poll < POLLS; poll += 1) {
      const got = await this.server.getTransaction(sent.hash);
      if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        const value = got.returnValue;
        return { hash: sent.hash, returned: value === undefined ? undefined : scValToNative(value) };
      }
      if (got.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new VaultError(`The transaction failed on chain: ${describeResult(got.resultXdr)}`, { hash: sent.hash });
      }
      await sleep(1_000);
    }
    throw new VaultError("The network did not report the transaction in time.", { hash: sent.hash });
  }
}

const SOROBAN_OPERATIONS = new Set(["invokeHostFunction", "extendFootprintTtl", "restoreFootprint"]);

function isSorobanTx(tx: Transaction): boolean {
  return tx.operations.some((operation) => SOROBAN_OPERATIONS.has(operation.type));
}

/** The transaction and operation result codes, for classic failures. */
function describeResult(result: xdr.TransactionResult): string {
  const outer = result.result;
  if (outer.type !== "txFailed") return outer.type;
  const codes = outer.results.map((entry) => (entry.type === "opInner" ? JSON.stringify(entry.tr) : entry.type));
  return codes.join(", ");
}
