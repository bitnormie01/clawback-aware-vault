/** `pnpm demo`: the whole flow on Testnet with fresh throwaway accounts. */
import { mkdir, writeFile } from "node:fs/promises";
import { Chain } from "../client.js";
import { runScenario } from "../scenario.js";
import { REPO_ROOT, deployment } from "./files.js";

const chain = new Chain();
const { wasmHash } = await deployment();
console.log("Clawback-Aware Vault on Stellar Testnet. No keys or wallet needed.\n");
const record = await runScenario(chain, wasmHash, (line) => console.log(line));
await mkdir(new URL("demo-output/", REPO_ROOT), { recursive: true });
await writeFile(new URL("demo-output/record.json", REPO_ROOT), `${JSON.stringify(record, null, 2)}\n`);
console.log(`\nAll ${record.checks.length} checks passed. Vault: ${chain.network.explorer}/contract/${record.vault}`);
console.log("Full record: demo-output/record.json");
