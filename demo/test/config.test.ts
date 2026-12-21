import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_HORIZON_URL, DEFAULT_RPC_URL, REPO_ROOT, TESTNET_PASSPHRASE, loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("returns testnet defaults with paths under the repo root", () => {
    const config = loadConfig({}, "/repo");
    expect(config.rpcUrl).toBe(DEFAULT_RPC_URL);
    expect(config.horizonUrl).toBe(DEFAULT_HORIZON_URL);
    expect(config.passphrase).toBe(TESTNET_PASSPHRASE);
    expect(config.wasmPath).toBe(resolve("/repo", "target/wasm32v1-none/release/clawback_vault.wasm"));
    expect(config.recordPath).toBe(resolve("/repo", "demo-output/record.json"));
    expect(config.pollLimit).toBe(30);
    expect(config.pollIntervalMs).toBe(1000);
  });

  it("finds the repo root two levels above demo/src", () => {
    expect(resolve(REPO_ROOT, "demo", "src")).toBe(resolve(import.meta.dirname, "..", "src"));
  });

  it("takes overrides from the environment", () => {
    const config = loadConfig({ STELLAR_RPC_URL: "https://rpc.example", POLL_LIMIT: "5", RECORD_PATH: "out/r.json" }, "/repo");
    expect(config.rpcUrl).toBe("https://rpc.example");
    expect(config.pollLimit).toBe(5);
    expect(config.recordPath).toBe(resolve("/repo", "out/r.json"));
  });

  it("refuses a passphrase other than testnet's", () => {
    expect(() => loadConfig({ STELLAR_NETWORK_PASSPHRASE: "Public Global Stellar Network ; September 2015" }, "/repo")).toThrow(
      "testnet only",
    );
  });

  it("refuses a bad poll limit", () => {
    expect(() => loadConfig({ POLL_LIMIT: "0" }, "/repo")).toThrow("POLL_LIMIT");
  });
});
