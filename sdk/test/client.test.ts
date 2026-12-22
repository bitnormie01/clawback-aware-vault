import { Account, Keypair, Operation, rpc, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { Chain } from "../src/client.js";
import { explainFailure } from "../src/errors.js";
import { TESTNET } from "../src/network.js";
import { keypairSigner } from "../src/signer.js";

const signer = keypairSigner(Keypair.random().secret());
const classic = [Operation.setOptions({})];

/** Only the calls a classic `send` makes. */
function fakeServer(over: Record<string, unknown>): rpc.Server {
  return {
    getAccount: async () => new Account(signer.address, "1"),
    sendTransaction: async () => ({ status: "PENDING", hash: "abc" }),
    getTransaction: async () => ({ status: rpc.Api.GetTransactionStatus.SUCCESS }),
    ...over,
  } as unknown as rpc.Server;
}

describe("Chain.send", () => {
  it("signs, sends and returns the hash", async () => {
    const sendTransaction = vi.fn(async () => ({ status: "PENDING", hash: "abc" }));
    const chain = new Chain(TESTNET, fakeServer({ sendTransaction }));
    await expect(chain.send(signer, classic)).resolves.toEqual({ hash: "abc", returned: undefined });
    expect(sendTransaction).toHaveBeenCalledOnce();
  });

  it("names the code when the network rejects the transaction", async () => {
    const rejected = { status: "ERROR", hash: "abc", errorResult: { result: { type: "txBadSeq" } } };
    const chain = new Chain(TESTNET, fakeServer({ sendTransaction: async () => rejected }));
    await expect(chain.send(signer, classic)).rejects.toThrow("txBadSeq");
  });

  it("reports a failure on chain with its hash", async () => {
    const failed = {
      status: rpc.Api.GetTransactionStatus.FAILED,
      resultXdr: { result: { type: "txInsufficientFee" } } as unknown as xdr.TransactionResult,
    };
    const chain = new Chain(TESTNET, fakeServer({ getTransaction: async () => failed }));
    await expect(chain.send(signer, classic)).rejects.toMatchObject({ hash: "abc" });
  });

  it("turns a simulation refusal into the contract's message", async () => {
    const simulateTransaction = async () => ({ error: "HostError: Error(Contract, #4)", events: [], id: "1" });
    const chain = new Chain(TESTNET, fakeServer({ simulateTransaction }));
    const call = [Operation.invokeContractFunction({ contract: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM", function: "x", args: [] })];
    await expect(chain.send(signer, call)).rejects.toMatchObject({ code: 4 });
  });
});

describe("explainFailure", () => {
  it("knows vault, asset and vault-module codes", () => {
    expect(explainFailure("Error(Contract, #3)").message).toMatch(/more than this holder's position/);
    expect(explainFailure("Error(Contract, #11)").message).toMatch(/frozen/);
    expect(explainFailure("Error(Contract, #408)").code).toBe(408);
  });

  it("explains a missing signature and keeps only the first line otherwise", () => {
    expect(explainFailure("Error(Auth, InvalidAction)").message).toMatch(/signature/);
    expect(explainFailure("boom\ndiagnostics").message).toBe("boom");
  });
});
