import {
  describeStep,
  executeClawback,
  formatAmount,
  freezeSteps,
  parseAmount,
  payOp,
  planClawback,
  readHoldings,
  reconcileOp,
  sacClawbackOp,
  type ClawbackPlan,
  type Holdings,
  type Signer,
  type VaultInfo,
} from "@clawback-vault/sdk";
import { StrKey } from "@stellar/stellar-sdk";
import { useState, type FormEvent } from "react";
import { chain, toFailure, type Actions } from "../useVault.js";
import { AmountForm } from "./AmountForm.js";

export interface Party {
  name: string;
  address: string;
}

interface Props {
  vault: VaultInfo;
  signer: Signer;
  parties: Party[];
  actions: Actions;
}

const isHolder = (address: string): boolean =>
  StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address);

function HolderField({ value, parties, onChange }: { value: string; parties: Party[]; onChange(v: string): void }) {
  return (
    <label className="holder">
      <span>Account address</span>
      <input value={value} placeholder="G…" spellCheck={false} onChange={(e) => onChange(e.target.value.trim())} />
      {parties.length > 0 && (
        <span className="picks">
          {parties.map((party) => (
            <button
              type="button"
              key={party.address}
              className={party.address === value ? "pick on" : "pick"}
              onClick={() => onChange(party.address)}
            >
              {party.name}
            </button>
          ))}
        </span>
      )}
    </label>
  );
}

interface Preview {
  holdings: Holdings;
  plan: ClawbackPlan;
}

export function Issuer({ vault, signer, parties, actions }: Props) {
  const { run, busy } = actions;
  const [recipient, setRecipient] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [unfreeze, setUnfreeze] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [problem, setProblem] = useState<string>();
  const nameOf = (address: string) => parties.find((p) => p.address === address)?.name ?? "this account";

  const changeTarget = (value: string) => {
    setTarget(value);
    setPreview(undefined);
    setProblem(undefined);
  };

  const review = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(undefined);
    try {
      if (!isHolder(target)) throw new Error("Enter the account's address (it starts with G or C).");
      const holdings = await readHoldings(chain, [vault], target);
      const plan = planClawback(target, amount === "" ? "all" : parseAmount(amount), holdings, { unfreeze });
      setPreview({ holdings, plan });
    } catch (err) {
      setPreview(undefined);
      setProblem(toFailure(err).message);
    }
  };

  /** Both locks: the vault's and, when there is a trustline, the asset's. */
  const freeze = (on: boolean) =>
    run(`${on ? "Freeze" : "Unfreeze"} ${nameOf(target)}`, async (progress) => {
      const holdings = await readHoldings(chain, [vault], target);
      const plan = { holder: target, total: 0n, shortfall: 0n, steps: freezeSteps(holdings, on) };
      await executeClawback(chain, signer, vault.sac, plan, (step) =>
        progress({ ...step, label: `Issuer: ${step.label.toLowerCase()} (${nameOf(target)})` }),
      );
    });

  const send = (label: string, operation: ReturnType<typeof reconcileOp>) =>
    run(label, async (progress) => {
      const { hash } = await chain.send(signer, [operation]);
      progress({ label: `Issuer: ${label.charAt(0).toLowerCase()}${label.slice(1)}`, hash });
    });

  return (
    <div className="columns">
      <section className="card primary">
        <h3>Claw back from one depositor</h3>
        <p className="muted">
          The helper looks in the account's wallet and in this vault, then charges only that account.
        </p>
        <form onSubmit={(e) => void review(e)}>
          <HolderField value={target} parties={parties} onChange={changeTarget} />
          <label>
            <span>
              Amount <small>({vault.code}, empty for everything)</small>
            </span>
            <input
              inputMode="decimal"
              value={amount}
              placeholder="all"
              onChange={(e) => {
                setAmount(e.target.value);
                setPreview(undefined);
              }}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={unfreeze}
              onChange={(e) => {
                setUnfreeze(e.target.checked);
                setPreview(undefined);
              }}
            />
            <span>Unfreeze the account afterwards</span>
          </label>
          <button type="submit" disabled={!!busy || target === ""}>
            Review the plan
          </button>
        </form>
        {problem && <p className="problem">{problem}</p>}
        {preview && (
          <div className="plan">
            <p>
              {nameOf(preview.plan.holder)} has {formatAmount(preview.holdings.wallet)} {vault.code} in the wallet and{" "}
              {formatAmount(preview.holdings.vaults[0].value)} {vault.code} in the vault.
            </p>
            <ol>
              {preview.plan.steps.map((step, i) => (
                <li key={i}>
                  {describeStep(step)}
                  {"amount" in step && `: ${formatAmount(step.amount)} ${vault.code}`}
                </li>
              ))}
            </ol>
            {preview.plan.shortfall > 0n && (
              <p className="problem">
                {formatAmount(preview.plan.shortfall)} {vault.code} is in neither place.
              </p>
            )}
            <button
              type="button"
              className="danger"
              disabled={!!busy}
              onClick={() => {
                const { plan } = preview;
                setPreview(undefined);
                void run("Clawback", async (progress) => {
                  await executeClawback(chain, signer, vault.sac, plan, (step) =>
                    progress({ ...step, label: `Issuer: ${step.label.toLowerCase()} (${nameOf(plan.holder)})` }),
                  );
                });
              }}
            >
              Claw back {formatAmount(preview.plan.total)} {vault.code}
            </button>
          </div>
        )}
        <div className="row">
          <button type="button" className="quiet" disabled={!!busy || !isHolder(target)} onClick={() => void freeze(true)}>
            Freeze only
          </button>
          <button type="button" className="quiet" disabled={!!busy || !isHolder(target)} onClick={() => void freeze(false)}>
            Unfreeze
          </button>
        </div>
      </section>

      <div className="stack">
        <section className="card">
          <h3>Issue {vault.code}</h3>
          <p className="muted">The recipient needs a trustline first.</p>
          <HolderField value={recipient} parties={parties} onChange={setRecipient} />
          <AmountForm
            label="Amount"
            code={vault.code}
            action="Issue"
            disabled={!!busy || !isHolder(recipient)}
            onSubmit={(units) =>
              send(`Issue ${formatAmount(units)} ${vault.code} to ${nameOf(recipient)}`, payOp(signer.address, recipient, vault.asset, units))
            }
          />
        </section>

        <section className="card">
          <h3>What happens without attribution</h3>
          <p className="muted">
            A plain asset clawback on the vault names nobody. The vault logs it and every depositor shares it.
          </p>
          <AmountForm
            label="Claw from the vault's own balance"
            code={vault.code}
            action="Plain clawback"
            max={vault.totalAssets}
            disabled={!!busy || vault.totalAssets === 0n}
            onSubmit={(units) => send("Plain clawback of the vault", sacClawbackOp(vault.sac, vault.id, units))}
          />
          <button type="button" className="quiet" disabled={!!busy} onClick={() => void send("Book losses", reconcileOp(vault.id))}>
            Book it in the loss log
          </button>
        </section>
      </div>
    </div>
  );
}
