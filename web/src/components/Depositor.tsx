import {
  depositOp,
  formatAmount,
  redeemOp,
  trustOp,
  withdrawOp,
  type Loss,
  type Position,
  type Signer,
  type VaultInfo,
} from "@clawback-vault/sdk";
import { describeLoss, when } from "../lib/format.js";
import { chain, type Actions } from "../useVault.js";
import { Address } from "./Address.js";
import { AmountForm } from "./AmountForm.js";

interface Props {
  vault: VaultInfo;
  signer: Signer;
  name: string;
  position?: Position;
  losses: Loss[];
  actions: Actions;
}

function status(position: Position): { text: string; tone: "ok" | "warn" } {
  if (!position.funded) return { text: "Account not funded yet", tone: "warn" };
  if (!position.trustline) return { text: `No trustline for this asset yet`, tone: "warn" };
  if (!position.authorized) return { text: "Frozen by the issuer", tone: "warn" };
  return { text: "Active", tone: "ok" };
}

export function Depositor({ vault, signer, name, position, losses, actions }: Props) {
  if (!position) return <p className="muted">Reading the account…</p>;
  const { run, busy } = actions;
  const me = signer.address;
  const state = status(position);
  const mine = losses.map((loss) => ({ loss, view: describeLoss(loss, me, vault.code) }));
  const charged = losses.filter((l) => l.holder === me).reduce((sum, l) => sum + l.amount, 0n);

  const send = (label: string, operation: ReturnType<typeof depositOp>) =>
    run(label, async (progress) => {
      const { hash } = await chain.send(signer, [operation]);
      progress({ label: `${name}: ${label.toLowerCase()}`, hash });
    });

  return (
    <div className="columns">
      <section className="card">
        <h3>{name}'s account</h3>
        <Address id={me} />
        <p className={`status ${state.tone}`}>{state.text}</p>
        <dl className="figures">
          <div>
            <dt>In the vault</dt>
            <dd>
              {formatAmount(position.value)} <small>{vault.code}</small>
            </dd>
          </div>
          <div>
            <dt>In the wallet</dt>
            <dd>
              {formatAmount(position.wallet)} <small>{vault.code}</small>
            </dd>
          </div>
          <div>
            <dt>Vault shares</dt>
            <dd>
              {formatAmount(position.shares, vault.shareDecimals)} <small>{vault.symbol}</small>
            </dd>
          </div>
          <div>
            <dt>Clawed back from {name}</dt>
            <dd>
              {formatAmount(charged)} <small>{vault.code}</small>
            </dd>
          </div>
        </dl>

        {!position.funded && (
          <button type="button" disabled={!!busy} onClick={() => void run("Funding", () => chain.fund(me))}>
            Fund with Testnet XLM
          </button>
        )}
        {position.funded && !position.trustline && (
          <button type="button" disabled={!!busy} onClick={() => void send("Add trustline", trustOp(me, vault.asset))}>
            Add the {vault.code} trustline
          </button>
        )}

        <AmountForm
          label="Deposit"
          code={vault.code}
          action="Deposit"
          max={position.wallet}
          disabled={!!busy || !position.authorized}
          onSubmit={(units) => send("Deposit", depositOp(vault.id, me, units))}
        />
        <AmountForm
          label="Withdraw"
          code={vault.code}
          action="Withdraw"
          max={position.value}
          disabled={!!busy || !position.authorized || position.shares === 0n}
          onSubmit={(units) =>
            // the whole position goes as shares, so no dust is left behind
            send("Withdraw", units === position.value ? redeemOp(vault.id, me, position.shares) : withdrawOp(vault.id, me, units))
          }
        />
        {!position.authorized && position.shares > 0n && (
          <p className="note">
            While the freeze lasts the vault refuses to pay this account or move its shares, to any receiver.
          </p>
        )}
      </section>

      <section className="card">
        <h3>{name}'s loss history</h3>
        {mine.length === 0 ? (
          <p className="muted">No clawback has touched this vault.</p>
        ) : (
          <ul className="history">
            {mine.map(({ loss, view }) => (
              <li key={loss.seq} className={view.forViewer}>
                <span className="muted">{when(loss.timestamp)}</span>
                {view.forViewer === "charged" && <span>The issuer named {name}: {view.amount} taken.</span>}
                {view.forViewer === "untouched" && (
                  <span>
                    {view.amount} clawed back from another depositor. {name} lost nothing.
                  </span>
                )}
                {view.forViewer === "shared" && (
                  <span>
                    {view.amount} clawed back naming nobody: every position held then lost {view.ifShared}.
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
