/**
 * `pnpm keep-alive [days]`: pays rent for the reference vault's code, instance, asset
 * contract, balances and loss log. Uses a fresh friendbot account, so it needs no key.
 */
import { Chain } from "../client.js";
import { keypairSigner, newSecret } from "../signer.js";
import { extendOperation, readOnlyFootprint, vaultKeys } from "../ttl.js";
import { readLosses, readVault } from "../vault.js";
import { deployment } from "./files.js";

const days = Number(process.argv[2] ?? "90");
if (!Number.isInteger(days) || days < 1 || days > 170) throw new Error("days must be a whole number from 1 to 170");

const chain = new Chain();
const { vault: id, wasmHash, issuer, ...reference } = await deployment();
const vault = await readVault(chain, id);
const losses = await readLosses(chain, id);
const { alice, bob } = reference as unknown as { alice: string; bob: string };
const holders = [...new Set([issuer, alice, bob, ...losses.flatMap((l) => (l.holder ? [l.holder] : []))])];

const payer = keypairSigner(newSecret());
await chain.fund(payer.address);
// entries that do not exist (a holder with no shares) are skipped by the network
const keys = vaultKeys({ id, sac: vault.sac, wasmHash, holders, losses: losses.length });
const { hash } = await chain.send(payer, [extendOperation(days)], [], readOnlyFootprint(keys));
console.log(`Extended ${keys.length} entries to ${days} days: ${chain.network.explorer}/tx/${hash}`);
