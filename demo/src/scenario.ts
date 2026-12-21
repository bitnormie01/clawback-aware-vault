import type { Chain, ContractEvent, TxResult } from "./chain.js";
import { DemoStop, stopFrom } from "./errors.js";
import type { RunRecord } from "./record.js";

/** 1,000 tokens in asset units (7 decimals). */
export const THOUSAND = 10_000_000_000n;
export const FIVE_HUNDRED = 5_000_000_000n;
export const FOUR_HUNDRED = 4_000_000_000n;
export const TWO_HUNDRED = 2_000_000_000n;
export const EIGHT_HUNDRED = 8_000_000_000n;

/** Every step, in order. A transaction step records its hash. */
export const STEP_NAMES = [
  "fund_issuer",
  "fund_A",
  "fund_B",
  "set_flags",
  "preflight_flags",
  "deploy_sac",
  "trust_A",
  "trust_B",
  "pay_A_1000",
  "pay_B_1000",
  "upload_wasm",
  "deploy_vault",
  "deposit_A_1000",
  "deposit_B_1000",
  "clawback_holder_A",
  "withdraw_B_all",
  "pay_A_500",
  "pay_B_500",
  "deposit_A_500",
  "deposit_B_500",
  "sac_clawback_vault_200",
  "reconcile",
  "withdraw_A_all",
  "withdraw_B_all_final",
] as const;

export type StepName = (typeof STEP_NAMES)[number];

export type StepEntry = RunRecord["steps"][number];

function findEvent(events: ContractEvent[], name: string): ContractEvent | undefined {
  return events.find((e) => e.topics[0] === name);
}

/**
 * Runs the money shot and the fallback, filling `record` as it goes.
 * Throws DemoStop naming the step that failed; the record keeps every step before it.
 */
export async function runScenario(chain: Chain, record: RunRecord, onStep: (step: StepEntry) => void = () => {}): Promise<void> {
  const done = (name: StepName, tx?: TxResult): void => {
    const entry: StepEntry = { name };
    if (tx) {
      entry.txHash = tx.hash;
      if (tx.returnValue !== undefined) entry.returnValue = tx.returnValue.toString();
      if (tx.events.length > 0) entry.events = tx.events;
    }
    record.steps.push(entry);
    onStep(entry);
  };

  const step = async <T>(name: StepName, action: () => Promise<T>): Promise<T> => {
    try {
      return await action();
    } catch (err) {
      throw stopFrom(name, err);
    }
  };

  const check = (stepName: StepName, name: string, expected: string, actual: string): void => {
    const pass = expected === actual;
    record.checks.push({ name, expected, actual, pass });
    if (!pass) {
      throw new DemoStop(stepName, `check failed: ${name} expected ${expected}, got ${actual}`);
    }
  };

  const figures = async (label: string, a: string, b: string): Promise<void> => {
    record.figures.push({
      label,
      A: { shares: (await chain.sharesOf(a)).toString(), assets: (await chain.assetsOf(a)).toString() },
      B: { shares: (await chain.sharesOf(b)).toString(), assets: (await chain.assetsOf(b)).toString() },
    });
  };

  // 1. Accounts
  const issuer = await step("fund_issuer", () => chain.newAccount("issuer"));
  record.accounts.issuer = issuer;
  done("fund_issuer");
  const a = await step("fund_A", () => chain.newAccount("A"));
  record.accounts.A = a;
  done("fund_A");
  const b = await step("fund_B", () => chain.newAccount("B"));
  record.accounts.B = b;
  done("fund_B");

  // 2. Flags first, then the preflight
  done("set_flags", await step("set_flags", () => chain.setClawbackFlags(issuer)));
  const flags = await step("preflight_flags", () => chain.issuerFlags(issuer));
  if (!flags.revocable || !flags.clawback) {
    throw new DemoStop(
      "preflight_flags",
      "issuer flags missing",
      "the issuer needs AUTH_REVOCABLE and AUTH_CLAWBACK_ENABLED before any balance exists",
    );
  }
  done("preflight_flags");

  // 3. Asset
  const sac = await step("deploy_sac", () => chain.deploySac(issuer));
  record.contracts.sac = sac.sac;
  done("deploy_sac", sac.tx);
  done("trust_A", await step("trust_A", () => chain.trust(a)));
  done("trust_B", await step("trust_B", () => chain.trust(b)));
  done("pay_A_1000", await step("pay_A_1000", () => chain.pay(a, THOUSAND)));
  done("pay_B_1000", await step("pay_B_1000", () => chain.pay(b, THOUSAND)));

  // 4. Vault
  const vault = await step("upload_wasm", () => chain.deployVault());
  record.contracts.vault = vault.vault;
  done("upload_wasm", vault.uploadTx);
  done("deploy_vault", vault.deployTx);
  done("deposit_A_1000", await step("deposit_A_1000", () => chain.deposit(a, THOUSAND)));
  done("deposit_B_1000", await step("deposit_B_1000", () => chain.deposit(b, THOUSAND)));
  await step("deposit_B_1000", () => figures("before", a, b));

  // 5. Money shot
  const claw = await step("clawback_holder_A", () => chain.clawbackHolder(a, 0n));
  done("clawback_holder_A", claw);
  check("clawback_holder_A", "clawback_holder returned 1,000", THOUSAND.toString(), String(claw.returnValue));
  const targeted = findEvent(claw.events, "targeted_clawback");
  check(
    "clawback_holder_A",
    "targeted_clawback names A with amount 1,000",
    `${a} ${THOUSAND}`,
    targeted ? `${targeted.topics[1]} ${targeted.data.amount}` : "no event",
  );
  check("clawback_holder_A", "A's shares are 0", "0", (await step("clawback_holder_A", () => chain.sharesOf(a))).toString());
  check("clawback_holder_A", "B's position is still 1,000", THOUSAND.toString(), (await step("clawback_holder_A", () => chain.assetsOf(b))).toString());
  await step("clawback_holder_A", () => figures("after clawback_holder(A, 0)", a, b));

  const bBefore = await step("withdraw_B_all", () => chain.balance(b));
  const bShares = await step("withdraw_B_all", () => chain.sharesOf(b));
  done("withdraw_B_all", await step("withdraw_B_all", () => chain.withdraw(b, bShares)));
  const bAfter = await step("withdraw_B_all", () => chain.balance(b));
  check("withdraw_B_all", "B's withdrawal paid 1,000", THOUSAND.toString(), (bAfter - bBefore).toString());

  // 6. Fallback
  done("pay_A_500", await step("pay_A_500", () => chain.pay(a, FIVE_HUNDRED)));
  done("pay_B_500", await step("pay_B_500", () => chain.pay(b, FIVE_HUNDRED)));
  done("deposit_A_500", await step("deposit_A_500", () => chain.deposit(a, FIVE_HUNDRED)));
  done("deposit_B_500", await step("deposit_B_500", () => chain.deposit(b, FIVE_HUNDRED)));
  done("sac_clawback_vault_200", await step("sac_clawback_vault_200", () => chain.sacClawback(vault.vault, TWO_HUNDRED)));
  const rec = await step("reconcile", () => chain.reconcile());
  done("reconcile", rec);
  check("reconcile", "reconcile booked 200", TWO_HUNDRED.toString(), String(rec.returnValue));
  const loss = findEvent(rec.events, "unattributed_loss");
  check(
    "reconcile",
    "unattributed_loss has amount 200 and total_assets_after 800",
    `${TWO_HUNDRED} ${EIGHT_HUNDRED}`,
    loss ? `${loss.data.amount} ${loss.data.total_assets_after}` : "no event",
  );
  const aWorth = await step("reconcile", () => chain.assetsOf(a));
  const bWorth = await step("reconcile", () => chain.assetsOf(b));
  check("reconcile", "A and B are each worth 400", `${FOUR_HUNDRED} ${FOUR_HUNDRED}`, `${aWorth} ${bWorth}`);
  await step("reconcile", () => figures("after unattributed loss of 200", a, b));

  const aBefore = await step("withdraw_A_all", () => chain.balance(a));
  const aShares = await step("withdraw_A_all", () => chain.sharesOf(a));
  done("withdraw_A_all", await step("withdraw_A_all", () => chain.withdraw(a, aShares)));
  const aAfter = await step("withdraw_A_all", () => chain.balance(a));
  const bBefore2 = await step("withdraw_B_all_final", () => chain.balance(b));
  const bShares2 = await step("withdraw_B_all_final", () => chain.sharesOf(b));
  done("withdraw_B_all_final", await step("withdraw_B_all_final", () => chain.withdraw(b, bShares2)));
  const bAfter2 = await step("withdraw_B_all_final", () => chain.balance(b));
  check(
    "withdraw_B_all_final",
    "both final withdrawals paid 400",
    `${FOUR_HUNDRED} ${FOUR_HUNDRED}`,
    `${aAfter - aBefore} ${bAfter2 - bBefore2}`,
  );
}
