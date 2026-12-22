import { readFile } from "node:fs/promises";

/** The repository root: three levels above sdk/src/cli/. */
export const REPO_ROOT = new URL("../../../", import.meta.url);

/** The committed Testnet deployment, shared with the web app. */
export interface Deployment {
  wasmHash: string;
  vault: string;
  asset: string;
  issuer: string;
}

export async function deployment(): Promise<Deployment> {
  return JSON.parse(await readFile(new URL("deployments/testnet.json", REPO_ROOT), "utf8")) as Deployment;
}
