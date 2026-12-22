/**
 * The issuer helper on the command line.
 *
 *   pnpm issuer status --holder G... --vault C... [--vault C...]
 *   pnpm issuer clawback --holder G... --vault C... --amount 250|all [--dry-run] [--unfreeze]
 *
 * `clawback` signs with the asset admin's secret key from the ISSUER_SECRET
 * environment variable. Testnet only.
 */
import { parseArgs } from "node:util";
import { formatAmount, parseAmount } from "../amounts.js";
import { Chain } from "../client.js";
import { describeStep, executeClawback, planClawback, readHoldings } from "../issuer.js";
import { keypairSigner } from "../signer.js";
import { readVault } from "../vault.js";

const usage = "usage: pnpm issuer <status|clawback> --holder G... --vault C... [--amount N|all] [--dry-run] [--unfreeze]";

const { values, positionals } = parseArgs({
  // pnpm passes a literal "--" through
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  allowPositionals: true,
  options: {
    holder: { type: "string" },
    vault: { type: "string", multiple: true },
    amount: { type: "string" },
    "dry-run": { type: "boolean" },
    unfreeze: { type: "boolean" },
  },
});
const [command] = positionals;
if ((command !== "status" && command !== "clawback") || !values.holder || !values.vault) throw new Error(usage);

const chain = new Chain();
const vaults = await Promise.all(values.vault.map((id) => readVault(chain, id)));
const holdings = await readHoldings(chain, vaults, values.holder);
const code = vaults[0].code;
console.log(`${values.holder}\n  wallet: ${formatAmount(holdings.wallet)} ${code}`);
for (const { vault, value } of holdings.vaults) console.log(`  vault ${vault}: ${formatAmount(value)} ${code}`);

if (command === "clawback") {
  if (!values.amount) throw new Error(usage);
  const amount = values.amount === "all" ? "all" : parseAmount(values.amount);
  const plan = planClawback(values.holder, amount, holdings, { unfreeze: values.unfreeze });
  console.log(`\nPlan: take ${formatAmount(plan.total)} ${code}`);
  for (const step of plan.steps) {
    console.log(`  - ${describeStep(step)}${"amount" in step ? `: ${formatAmount(step.amount)} ${code}` : ""}`);
  }
  if (plan.shortfall > 0n) console.log(`  ${formatAmount(plan.shortfall)} ${code} is in neither place.`);
  if (!values["dry-run"]) {
    const secret = process.env.ISSUER_SECRET;
    if (!secret) throw new Error("Set ISSUER_SECRET to the asset admin's secret key, or use --dry-run.");
    const admin = keypairSigner(secret);
    const wrong = vaults.find((v) => v.admin !== admin.address);
    if (wrong) throw new Error(`ISSUER_SECRET is not the admin of vault ${wrong.id}.`);
    await executeClawback(chain, admin, vaults[0].sac, plan, (step) =>
      console.log(`  ${step.label}: ${chain.network.explorer}/tx/${step.hash}`),
    );
  }
}
