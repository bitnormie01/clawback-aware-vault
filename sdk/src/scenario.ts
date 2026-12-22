/** The whole story on a fresh sandbox, checking each claim the README makes. */
import { Operation } from "@stellar/stellar-sdk";
import { payOp, sacClawbackOp, setAuthorizedOp, trustOp } from "./asset.js";
import type { Chain, Sent } from "./client.js";
import { HOLDER_NOT_AUTHORIZED, VaultError } from "./errors.js";
import { executeClawback, planClawback, readHoldings } from "./issuer.js";
import { createSandbox, type Step } from "./setup.js";
import { keypairSigner } from "./signer.js";
import { depositOp, readLosses, readPosition, readVault, reconcileOp, redeemOp, setFrozenOp } from "./vault.js";

const TOKENS = 10_000_000n;

export interface Check {
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
}

export interface RunRecord {
  startedAt: string;
  wasmHash: string;
  vault?: string;
  asset?: string;
  accounts?: { issuer: string; alice: string; bob: string };
  steps: Step[];
  checks: Check[];
}

export async function runScenario(chain: Chain, wasmHash: string, log: (line: string) => void): Promise<RunRecord> {
  const record: RunRecord = { startedAt: new Date().toISOString(), wasmHash, steps: [], checks: [] };
  const step = (entry: Step): void => {
    record.steps.push(entry);
    log(`  ${entry.label}${entry.hash ? `  ${chain.network.explorer}/tx/${entry.hash}` : ""}`);
  };
  const sent = (label: string, tx: Sent): void => step({ label, hash: tx.hash });
  const check = (name: string, expected: unknown, actual: unknown): void => {
    const entry = { name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) };
    record.checks.push(entry);
    log(`  ${entry.pass ? "PASS" : "FAIL"}  ${name}: ${entry.actual}`);
    if (!entry.pass) throw new VaultError(`${name}: expected ${entry.expected}, got ${entry.actual}`);
  };

  const sandbox = await createSandbox(chain, wasmHash, step);
  const issuer = keypairSigner(sandbox.secrets.issuer);
  const alice = keypairSigner(sandbox.secrets.alice);
  const bob = keypairSigner(sandbox.secrets.bob);
  const vault = await readVault(chain, sandbox.vault);
  record.vault = vault.id;
  record.asset = vault.sac;
  record.accounts = { issuer: issuer.address, alice: alice.address, bob: bob.address };
  const position = (address: string) => readPosition(chain, vault, address);

  sent("Alice deposits 1,000", await chain.send(alice, [depositOp(vault.id, alice.address, 1_000n * TOKENS)]));
  sent("Bob deposits 1,000", await chain.send(bob, [depositOp(vault.id, bob.address, 1_000n * TOKENS)]));

  sent("Issuer freezes Alice in the vault", await chain.send(issuer, [setFrozenOp(vault.id, alice.address, true)]));
  sent("Issuer freezes Alice's asset balance", await chain.send(issuer, [setAuthorizedOp(vault.sac, alice.address, false)]));
  // Alice holds nothing outside the vault, so she can drop the frozen trustline and open a clean one
  sent("Alice removes her trustline", await chain.send(alice, [Operation.changeTrust({ asset: vault.asset, limit: "0" })]));
  sent("Alice adds it back, no longer frozen on the asset", await chain.send(alice, [trustOp(alice.address, vault.asset)]));
  const shares = (await position(alice.address)).shares;
  const escape = await chain.send(alice, [redeemOp(vault.id, alice.address, shares, bob.address)]).then(
    () => "it paid out",
    (err: VaultError) => `refused with error ${err.code}`,
  );
  check("Alice still cannot redeem, even to Bob", `refused with error ${HOLDER_NOT_AUTHORIZED}`, escape);

  const plan = planClawback(alice.address, "all", await readHoldings(chain, [vault], alice.address), { freeze: false });
  await executeClawback(chain, issuer, vault.sac, plan, step);
  check("Alice's shares after the named clawback", 0n, (await position(alice.address)).shares);
  check("Bob's position after the named clawback", 1_000n * TOKENS, (await position(bob.address)).value);

  const bobShares = (await position(bob.address)).shares;
  sent("Bob withdraws everything", await chain.send(bob, [redeemOp(vault.id, bob.address, bobShares)]));
  check("Bob's wallet", 1_000n * TOKENS, (await position(bob.address)).wallet);

  // Second round: what happens when the issuer does not name anyone.
  sent("Bob deposits 500", await chain.send(bob, [depositOp(vault.id, bob.address, 500n * TOKENS)]));
  sent("Issuer unfreezes Alice", await chain.send(issuer, [setFrozenOp(vault.id, alice.address, false)]));
  sent("Issuer pays Alice 500", await chain.send(issuer, [payOp(issuer.address, alice.address, vault.asset, 500n * TOKENS)]));
  sent("Alice deposits 500", await chain.send(alice, [depositOp(vault.id, alice.address, 500n * TOKENS)]));
  sent("Plain clawback of 200 from the vault", await chain.send(issuer, [sacClawbackOp(vault.sac, vault.id, 200n * TOKENS)]));
  const booked = await chain.send(bob, [reconcileOp(vault.id)]);
  sent("Anyone calls reconcile", booked);
  check("reconcile books", 200n * TOKENS, booked.returned);
  check("Alice's position after the unnamed loss", 400n * TOKENS, (await position(alice.address)).value);
  check("Bob's position after the unnamed loss", 400n * TOKENS, (await position(bob.address)).value);

  const losses = await readLosses(chain, vault.id);
  check(
    "the loss log names Alice, then nobody",
    `${alice.address} ${1_000n * TOKENS}, nobody ${200n * TOKENS}`,
    losses.map((l) => `${l.holder ?? "nobody"} ${l.amount}`).join(", "),
  );
  return record;
}
