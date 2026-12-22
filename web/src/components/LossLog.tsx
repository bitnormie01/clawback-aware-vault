import type { Loss, VaultInfo } from "@clawback-vault/sdk";
import { describeLoss, when } from "../lib/format.js";
import { Address } from "./Address.js";
import type { Party } from "./Issuer.js";

/** The vault's on-chain loss log, readable by anyone. */
export function LossLog({ vault, losses, parties }: { vault: VaultInfo; losses: Loss[]; parties: Party[] }) {
  return (
    <section className="card">
      <h2>Attribution log</h2>
      <p className="muted">Stored in the vault contract, so anyone can read it without an indexer.</p>
      {losses.length === 0 ? (
        <p>No clawback yet.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>When</th>
                <th>Charged to</th>
                <th>Amount</th>
                <th>Other depositors lost</th>
                <th>If it had been shared</th>
              </tr>
            </thead>
            <tbody>
              {losses.map((loss) => {
                const view = describeLoss(loss, undefined, vault.code);
                return (
                  <tr key={loss.seq}>
                    <td>{loss.seq + 1}</td>
                    <td>{when(loss.timestamp)}</td>
                    <td>
                      {view.holder ? (
                        <Address id={view.holder} name={parties.find((p) => p.address === view.holder)?.name} />
                      ) : (
                        <em>nobody named</em>
                      )}
                    </td>
                    <td>{view.amount}</td>
                    <td className={view.holder ? "ok" : "warn"}>{view.others}</td>
                    <td>{view.holder ? `everyone −${view.ifShared}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
