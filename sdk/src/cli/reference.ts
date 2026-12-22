/**
 * `pnpm deploy:reference`: uploads the built WASM, creates the reference vault that the
 * README and the demo video use, and writes deployments/testnet.json. The three secret
 * keys go to .keys/reference.json, which git ignores.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Operation } from "@stellar/stellar-sdk";
import { Chain } from "../client.js";
import { createSandbox } from "../setup.js";
import { keypairSigner, newSecret } from "../signer.js";
import { REPO_ROOT } from "./files.js";

const chain = new Chain();
const wasm = await readFile(new URL("target/wasm32v1-none/release/clawback_vault.wasm", REPO_ROOT));
const wasmHash = createHash("sha256").update(wasm).digest("hex");

const uploader = keypairSigner(newSecret());
await chain.fund(uploader.address);
const upload = await chain.send(uploader, [Operation.uploadContractWasm({ wasm })]);
console.log(`WASM ${wasmHash} uploaded: ${upload.hash}`);

const sandbox = await createSandbox(chain, wasmHash, (step) => console.log(step.label, step.hash ?? ""));
const address = (secret: string) => keypairSigner(secret).address;
const issuer = address(sandbox.secrets.issuer);
const asset = String(await chain.read(Operation.invokeContractFunction({ contract: sandbox.vault, function: "query_asset", args: [] })));

await mkdir(new URL(".keys/", REPO_ROOT), { recursive: true });
await writeFile(new URL(".keys/reference.json", REPO_ROOT), JSON.stringify(sandbox, null, 2));
const deployment = {
  network: "testnet",
  wasmHash,
  uploadTx: upload.hash,
  vault: sandbox.vault,
  asset,
  assetCode: "CAV",
  issuer,
  alice: address(sandbox.secrets.alice),
  bob: address(sandbox.secrets.bob),
};
await writeFile(new URL("deployments/testnet.json", REPO_ROOT), `${JSON.stringify(deployment, null, 2)}\n`);
console.log(deployment);
