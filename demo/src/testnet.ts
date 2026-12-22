import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { type Account, Horizon, type Keypair, type Transaction, rpc, scValToNative } from "@stellar/stellar-sdk";
import { type FunderLike, fundAccount, newKeypair } from "./accounts.js";
import {
  type BalanceReader,
  type FlagReader,
  balanceOp,
  deploySacOp,
  mergeTx,
  paymentTx,
  readIssuerFlags,
  sacClawbackOp,
  sacId,
  setFlagsTx,
  trustTx,
  xlmBalance,
} from "./asset.js";
import type { Chain, Label, TxResult } from "./chain.js";
import type { Config } from "./config.js";
import { ChainError } from "./errors.js";
import { type HorizonLike, type RpcLike, type Sleep, invoke, invokeRaw, realSleep, submitClassic, view } from "./soroban.js";
import { addressArg, deployVaultOp, i128Arg, uploadWasmOp, vaultCallOp, wasmHash } from "./vault.js";

export interface TestnetDeps {
  server: RpcLike & FunderLike;
  horizon: HorizonLike & FlagReader & BalanceReader;
  sleep: Sleep;
  readWasm: (path: string) => Promise<Uint8Array>;
}

/** XLM, in stroops, kept on top of a large fee for the rest of the run and the minimum balance. */
const FEE_RESERVE = 1_000_000_000n;
/** Friendbot accounts merged into one payer at most; each holds 10,000 test XLM. */
const MAX_TOP_UPS = 5;

export function defaultDeps(config: Config): TestnetDeps {
  return {
    server: new rpc.Server(config.rpcUrl),
    horizon: new Horizon.Server(config.horizonUrl),
    sleep: realSleep,
    readWasm: async (path) => new Uint8Array(await readFile(path)),
  };
}

/**
 * The testnet Chain. Secrets stay in this closure; methods take public keys.
 * Calls must come in scenario order; an out-of-order call throws ChainError kind "order".
 */
export function createTestnetChain(config: Config, deps: TestnetDeps = defaultDeps(config)): Chain {
  const { server, horizon, sleep } = deps;
  const keys = new Map<Label, Keypair>();
  const byPublic = new Map<string, Keypair>();
  let sac: string | undefined;
  let vault: string | undefined;

  const order = (message: string): ChainError => new ChainError({ kind: "order", message });
  const signerFor = (publicKey: string): Keypair => {
    const kp = byPublic.get(publicKey);
    if (!kp) throw order(`no account for ${publicKey}`);
    return kp;
  };
  const issuerKey = (): Keypair => {
    const kp = keys.get("issuer");
    if (!kp) throw order("issuer not created");
    return kp;
  };
  const needSac = (): string => {
    if (!sac) throw order("SAC not deployed");
    return sac;
  };
  const needVault = (): string => {
    if (!vault) throw order("vault not deployed");
    return vault;
  };
  const classic = async (kp: Keypair, build: (account: Account) => Transaction): Promise<TxResult> => {
    const tx = build(await server.getAccount(kp.publicKey()));
    tx.sign(kp);
    return submitClassic(horizon, tx);
  };
  /** Merges fresh friendbot accounts into `payer` until it can pay `fee`. */
  const topUp = async (payer: string, fee: bigint): Promise<void> => {
    for (let used = 0; (await xlmBalance(horizon, payer)) < fee + FEE_RESERVE; used += 1) {
      if (used === MAX_TOP_UPS) {
        throw new ChainError({ kind: "fund", message: `the network asks ${fee} stroops, more than ${MAX_TOP_UPS} friendbot top-ups cover` });
      }
      const donor = newKeypair();
      await fundAccount(server, donor.publicKey(), sleep);
      await classic(donor, (account) => mergeTx(account, payer, config.passphrase));
    }
  };
  const vaultTx = (kp: Keypair, fn: Parameters<typeof vaultCallOp>[1], args: Parameters<typeof vaultCallOp>[2]): Promise<TxResult> =>
    invoke(server, config, kp, vaultCallOp(needVault(), fn, args), "vault", sleep);
  const vaultView = (fn: Parameters<typeof vaultCallOp>[1], args: Parameters<typeof vaultCallOp>[2]): Promise<bigint> =>
    view(server, config, issuerKey().publicKey(), vaultCallOp(needVault(), fn, args), "vault");

  return {
    async newAccount(label) {
      const kp = newKeypair();
      await fundAccount(server, kp.publicKey(), sleep);
      keys.set(label, kp);
      byPublic.set(kp.publicKey(), kp);
      return kp.publicKey();
    },
    async setClawbackFlags(issuer) {
      return classic(signerFor(issuer), (account) => setFlagsTx(account, config.passphrase));
    },
    async issuerFlags(issuer) {
      return readIssuerFlags(horizon, issuer);
    },
    async deploySac(issuer) {
      const tx = await invoke(server, config, signerFor(issuer), deploySacOp(issuer), "sac", sleep);
      sac = sacId(issuer, config.passphrase);
      return { sac, tx };
    },
    async trust(holder) {
      needSac();
      const issuer = issuerKey().publicKey();
      return classic(signerFor(holder), (account) => trustTx(account, issuer, config.passphrase));
    },
    async pay(to, amount) {
      needSac();
      return classic(issuerKey(), (account) => paymentTx(account, to, amount, config.passphrase));
    },
    async deployVault() {
      const sacAddress = needSac();
      const issuer = issuerKey();
      const wasm = await deps.readWasm(config.wasmPath);
      // on a busy network these two can cost more than one friendbot account holds
      const pay = (fee: bigint): Promise<void> => topUp(issuer.publicKey(), fee);
      const uploadTx = (await invokeRaw(server, config, issuer, uploadWasmOp(wasm), "vault", sleep, pay)).tx;
      const deployed = await invokeRaw(
        server,
        config,
        issuer,
        deployVaultOp(issuer.publicKey(), wasmHash(wasm), sacAddress, new Uint8Array(randomBytes(32))),
        "vault",
        sleep,
        pay,
      );
      if (deployed.retval === undefined) {
        throw new ChainError({ kind: "tx", hash: deployed.tx.hash, message: "deploy returned no contract address" });
      }
      vault = String(scValToNative(deployed.retval));
      return { vault, uploadTx, deployTx: deployed.tx };
    },
    async deposit(from, amount) {
      return vaultTx(signerFor(from), "deposit", [addressArg(from), i128Arg(amount)]);
    },
    async withdraw(owner, shares) {
      return vaultTx(signerFor(owner), "withdraw", [addressArg(owner), i128Arg(shares)]);
    },
    async clawbackHolder(user, amount) {
      return vaultTx(issuerKey(), "clawback_holder", [addressArg(user), i128Arg(amount)]);
    },
    async sacClawback(from, amount) {
      return invoke(server, config, issuerKey(), sacClawbackOp(needSac(), from, amount), "sac", sleep);
    },
    async reconcile() {
      const a = keys.get("A");
      if (!a) throw order("A not created");
      return vaultTx(a, "reconcile", []);
    },
    async sharesOf(user) {
      return vaultView("shares_of", [addressArg(user)]);
    },
    async assetsOf(user) {
      return vaultView("assets_of", [addressArg(user)]);
    },
    async balance(holder) {
      return view(server, config, issuerKey().publicKey(), balanceOp(needSac(), holder), "sac");
    },
  };
}
