import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const DEFAULT_RPC_URL = "https://soroban-testnet.stellar.org";
export const DEFAULT_HORIZON_URL = "https://horizon-testnet.stellar.org";

/** The repository root: two levels above demo/src/. */
export const REPO_ROOT: string = fileURLToPath(new URL("../../", import.meta.url));

export interface Config {
  rpcUrl: string;
  horizonUrl: string;
  passphrase: string;
  repoRoot: string;
  wasmPath: string;
  recordPath: string;
  pollLimit: number;
  pollIntervalMs: number;
}

export function loadConfig(env: Record<string, string | undefined> = process.env, repoRoot: string = REPO_ROOT): Config {
  const passphrase = env.STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE;
  if (passphrase !== TESTNET_PASSPHRASE) {
    throw new Error(`This demo runs on testnet only; got passphrase "${passphrase}".`);
  }
  const pollLimit = Number(env.POLL_LIMIT ?? "30");
  if (!Number.isInteger(pollLimit) || pollLimit < 1) {
    throw new Error(`POLL_LIMIT must be a whole number of at least 1; got "${env.POLL_LIMIT}".`);
  }
  return {
    rpcUrl: env.STELLAR_RPC_URL ?? DEFAULT_RPC_URL,
    horizonUrl: env.STELLAR_HORIZON_URL ?? DEFAULT_HORIZON_URL,
    passphrase,
    repoRoot,
    wasmPath: resolve(repoRoot, env.WASM_PATH ?? "target/wasm32v1-none/release/clawback_vault.wasm"),
    recordPath: resolve(repoRoot, env.RECORD_PATH ?? "demo-output/record.json"),
    pollLimit,
    pollIntervalMs: 1000,
  };
}
