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
