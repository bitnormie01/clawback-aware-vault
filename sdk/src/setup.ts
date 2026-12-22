/** Creating a vault over an asset, and giving depositors some of it. */
import { Asset } from "@stellar/stellar-sdk";
import { deploySacOp, ensureClawbackEnabled, invoke, payOp, sacId, trustOp } from "./asset.js";
import type { Chain } from "./client.js";
import { keypairSigner, newSecret, type Signer } from "./signer.js";
import { deployVaultOp } from "./vault.js";

export const DEMO_ASSET_CODE = "CAV";

export interface Step {
  label: string;
  hash?: string;
}

export type Progress = (step: Step) => void;

export function hexToBytes(hex: string): Uint8Array {
  const pairs = hex.match(/.{2}/g);
  if (!pairs || hex.length % 2 !== 0) throw new Error("not a hex string");
  return Uint8Array.from(pairs, (pair) => Number.parseInt(pair, 16));
}

/**
 * Makes a vault for the asset `code` issued by `issuer`: enables clawback on the
 * issuer, deploys the asset contract if nobody has, and deploys the vault from the
 * already uploaded code `wasmHash`.
 */
export async function createVault(
  chain: Chain,
  issuer: Signer,
  code: string,
  wasmHash: string,
  progress: Progress = () => {},
): Promise<string> {
  const asset = new Asset(code, issuer.address);
  const sac = sacId(asset, chain.network.passphrase);

  const flags = await ensureClawbackEnabled(chain, issuer);
  progress({ label: "Issuer can freeze and claw back", hash: flags });

  const exists = await chain.read(invoke(sac, "name")).then(
    () => true,
    () => false,
  );
  if (!exists) {
    const { hash } = await chain.send(issuer, [deploySacOp(asset)]);
    progress({ label: `Asset contract for ${code} deployed`, hash });
  }

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const deployed = await chain.send(issuer, [deployVaultOp(issuer.address, hexToBytes(wasmHash), sac, code, salt)]);
  progress({ label: "Vault deployed", hash: deployed.hash });
  return String(deployed.returned);
}

/**
 * Opens a trustline for each holder and pays it `units`, in one transaction that the
 * holders and the issuer all sign.
 */
export async function onboard(
  chain: Chain,
  issuer: Signer,
  holders: Signer[],
  code: string,
  units: bigint,
): Promise<string> {
  const asset = new Asset(code, issuer.address);
  const operations = holders.flatMap((holder) => [
    trustOp(holder.address, asset),
    payOp(issuer.address, holder.address, asset, units),
  ]);
  return (await chain.send(issuer, operations, holders)).hash;
}

export interface Sandbox {
  vault: string;
  secrets: { issuer: string; alice: string; bob: string };
}

/**
 * Everything a reader needs to try the whole flow alone: three funded throwaway
 * accounts, a test asset issued by the first, a vault for it, and 1,000 of the asset
 * for each of the other two.
 */
export async function createSandbox(chain: Chain, wasmHash: string, progress: Progress = () => {}): Promise<Sandbox> {
  const secrets = { issuer: newSecret(), alice: newSecret(), bob: newSecret() };
  const issuer = keypairSigner(secrets.issuer);
  const depositors = [keypairSigner(secrets.alice), keypairSigner(secrets.bob)];

  await Promise.all([issuer, ...depositors].map((signer) => chain.fund(signer.address)));
  progress({ label: "Three throwaway accounts funded by friendbot" });

  const vault = await createVault(chain, issuer, DEMO_ASSET_CODE, wasmHash, progress);

  const hash = await onboard(chain, issuer, depositors, DEMO_ASSET_CODE, 10_000_000_000n);
  progress({ label: `Alice and Bob each hold 1,000 ${DEMO_ASSET_CODE}`, hash });
  return { vault, secrets };
}
