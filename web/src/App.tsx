import { createSandbox, createVault, formatAmount, keypairSigner, payOp, type Sandbox, type Signer, type Step } from "@clawback-vault/sdk";
import { StrKey } from "@stellar/stellar-sdk";
import { useMemo, useState, type FormEvent } from "react";
import reference from "../../deployments/testnet.json";
import { Address } from "./components/Address.js";
import { Depositor } from "./components/Depositor.js";
import { Issuer, type Party } from "./components/Issuer.js";
import { LossLog } from "./components/LossLog.js";
import { short, txUrl } from "./lib/format.js";
import { loadSandbox, saveSandbox } from "./lib/store.js";
import { connectWallet } from "./lib/wallet.js";
import { chain, toFailure, useActions, useVault, type Failure } from "./useVault.js";

type Role = "depositor" | "issuer";
type Actor = "alice" | "bob" | "wallet";

const params = () => new URLSearchParams(window.location.search);

function remember(key: string, value: string): void {
  const next = params();
  next.set(key, value);
  window.history.replaceState(null, "", `?${next}`);
}

function initialVault(sandbox: Sandbox | undefined): string {
  const asked = params().get("vault");
  return asked && StrKey.isValidContract(asked) ? asked : (sandbox?.vault ?? reference.vault);
}

export function App() {
  const [sandbox, setSandbox] = useState(loadSandbox);
  const [vaultId, setVaultId] = useState(() => initialVault(sandbox));
  const [role, setRole] = useState<Role>(() => (params().get("role") === "issuer" ? "issuer" : "depositor"));
  const [actor, setActor] = useState<Actor>("alice");
  const [wallet, setWallet] = useState<Signer>();
  const [setup, setSetup] = useState<Step[]>();
  const [problem, setProblem] = useState<Failure>();

  // the throwaway keys only sign for the vault they were made with
  const keys = useMemo(() => {
    if (!sandbox || sandbox.vault !== vaultId) return undefined;
    return {
      issuer: keypairSigner(sandbox.secrets.issuer),
      alice: keypairSigner(sandbox.secrets.alice),
      bob: keypairSigner(sandbox.secrets.bob),
    };
  }, [sandbox, vaultId]);

  const parties: Party[] = useMemo(() => {
    const known = keys
      ? { alice: keys.alice.address, bob: keys.bob.address }
      : vaultId === reference.vault
        ? { alice: reference.alice, bob: reference.bob }
        : undefined;
    const list = known ? [{ name: "Alice", address: known.alice }, { name: "Bob", address: known.bob }] : [];
    if (wallet) list.push({ name: "My wallet", address: wallet.address });
    return list;
  }, [keys, vaultId, wallet]);

  const holders = useMemo(() => parties.map((p) => p.address), [parties]);
  const { state, error, refresh } = useVault(vaultId, holders);
  const actions = useActions(vaultId, refresh);
  const { vault, losses, positions } = state;

  const open = (id: string) => {
    setVaultId(id);
    setProblem(undefined);
    remember("vault", id);
  };

  const switchRole = (next: Role) => {
    setRole(next);
    remember("role", next);
  };

  const connect = async () => {
    setProblem(undefined);
    try {
      setWallet(await connectWallet());
      setActor("wallet");
    } catch (err) {
      setProblem(toFailure(err));
    }
  };

  const building = async (work: (progress: (step: Step) => void) => Promise<string>) => {
    setProblem(undefined);
    setSetup([]);
    try {
      open(await work((step) => setSetup((steps) => [...(steps ?? []), step])));
    } catch (err) {
      setProblem(toFailure(err));
    }
    setSetup(undefined);
  };

  const startSandbox = () =>
    building(async (progress) => {
      const made = await createSandbox(chain, reference.wasmHash, progress);
      saveSandbox(made);
      setSandbox(made);
      setActor("alice");
      return made.vault;
    });

  const depositorSigner: Signer | undefined = actor === "wallet" ? wallet : keys?.[actor];
  const depositorName = actor === "wallet" ? "My wallet" : actor === "alice" ? "Alice" : "Bob";
  const issuerSigner = [keys?.issuer, wallet].find((s) => s && s.address === vault?.admin);
  const walletPosition = wallet ? positions[wallet.address] : undefined;
  const failure = actions.failure ?? problem ?? error;

  return (
    <>
      <header>
        <div>
          <h1>Clawback-Aware Vault</h1>
          <p>A pooled vault where the issuer can claw back one depositor without taking from the others.</p>
        </div>
        <div className="header-actions">
          <span className="badge">Stellar Testnet</span>
          {wallet ? (
            <Address id={wallet.address} name="Wallet" />
          ) : (
            <button type="button" className="quiet" onClick={() => void connect()}>
              Connect Freighter / Varial
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="card start">
          <div>
            <h2>Try it with no wallet</h2>
            <p>
              One click makes three throwaway Testnet accounts (an issuer and two depositors, Alice and Bob), a test
              asset and your own vault. The keys stay in this browser.
            </p>
          </div>
          <div className="start-actions">
            <button type="button" disabled={!!setup || !!actions.busy} onClick={() => void startSandbox()}>
              {sandbox ? "Start a fresh sandbox" : "Start a sandbox"}
            </button>
            {sandbox && sandbox.vault !== vaultId && (
              <button type="button" className="quiet" onClick={() => open(sandbox.vault)}>
                Back to my sandbox
              </button>
            )}
            {vaultId !== reference.vault && (
              <button type="button" className="quiet" onClick={() => open(reference.vault)}>
                Reference vault
              </button>
            )}
          </div>
          {setup && (
            <ol className="progress" aria-live="polite">
              {setup.map((step) => (
                <li key={step.label}>{step.label}</li>
              ))}
              <li className="pending">Working on Testnet…</li>
            </ol>
          )}
          <OtherVault wallet={wallet} disabled={!!setup} onOpen={open} onCreate={(code) => {
            if (!wallet) return;
            void building(async (progress) => {
              await chain.fund(wallet.address);
              return createVault(chain, wallet, code, reference.wasmHash, progress);
            });
          }} />
        </section>

        {failure && (
          <div className="alert" role="alert">
            <span>
              {failure.message}{" "}
              {failure.hash && (
                <a href={txUrl(failure.hash)} target="_blank" rel="noreferrer">
                  transaction
                </a>
              )}
            </span>
            <button type="button" className="quiet" onClick={() => { actions.dismiss(); setProblem(undefined); if (error) void refresh(); }}>
              {error ? "Retry" : "Dismiss"}
            </button>
          </div>
        )}

        {!vault ? (
          state.loading && <p className="muted">Reading the vault from Testnet…</p>
        ) : (
          <>
            <section className="summary">
              <div>
                <span>Vault{vault.id === reference.vault ? " (reference)" : ""}</span>
                <Address id={vault.id} />
              </div>
              <div>
                <span>Assets held</span>
                <strong>
                  {formatAmount(vault.totalAssets)} {vault.code}
                </strong>
              </div>
              <div>
                <span>Shares outstanding</span>
                <strong>{formatAmount(vault.totalShares, vault.shareDecimals)}</strong>
              </div>
              <div>
                <span>Issuer (may claw back)</span>
                <Address id={vault.admin} />
              </div>
              <button type="button" className="quiet" disabled={state.loading} onClick={() => void refresh()}>
                {state.loading ? "Reading…" : "Refresh"}
              </button>
            </section>

            <nav className="tabs" aria-label="Who you are">
              <button type="button" className={role === "depositor" ? "on" : ""} onClick={() => switchRole("depositor")}>
                Depositor
              </button>
              <button type="button" className={role === "issuer" ? "on" : ""} onClick={() => switchRole("issuer")}>
                Issuer
              </button>
              {actions.busy && (
                <span className="busy" role="status">
                  {actions.busy}…
                </span>
              )}
            </nav>

            {role === "depositor" ? (
              <>
                <div className="actors">
                  <span>Signing as</span>
                  {keys && (
                    <>
                      <button type="button" className={actor === "alice" ? "pick on" : "pick"} onClick={() => setActor("alice")}>Alice</button>
                      <button type="button" className={actor === "bob" ? "pick on" : "pick"} onClick={() => setActor("bob")}>Bob</button>
                    </>
                  )}
                  <button type="button" className={actor === "wallet" ? "pick on" : "pick"} onClick={() => (wallet ? setActor("wallet") : void connect())}>
                    My wallet
                  </button>
                </div>
                {depositorSigner ? (
                  <>
                    <Depositor
                      key={depositorSigner.address}
                      vault={vault}
                      signer={depositorSigner}
                      name={depositorName}
                      position={positions[depositorSigner.address]}
                      losses={losses}
                      actions={actions}
                    />
                    {actor === "wallet" && keys && walletPosition?.trustline && (
                      <button
                        type="button"
                        className="quiet"
                        disabled={!!actions.busy}
                        onClick={() =>
                          void actions.run("Issuing", async (progress) => {
                            const op = payOp(keys.issuer.address, depositorSigner.address, vault.asset, 10_000_000_000n);
                            const { hash } = await chain.send(keys.issuer, [op]);
                            progress({ label: "Sandbox issuer: sent 1,000 to my wallet", hash });
                          })
                        }
                      >
                        Send my wallet 1,000 {vault.code} from the sandbox issuer
                      </button>
                    )}
                  </>
                ) : (
                  <p className="card">
                    You are viewing this vault without a key for it. Start a sandbox to get throwaway accounts, or
                    connect a wallet to deposit.
                  </p>
                )}
              </>
            ) : issuerSigner ? (
              <Issuer key={vault.id} vault={vault} signer={issuerSigner} parties={parties} actions={actions} />
            ) : (
              <p className="card">
                Only the asset's issuer, {short(vault.admin)}, can freeze or claw back here. Start a sandbox to be an
                issuer yourself, or connect the issuer's wallet.
              </p>
            )}

            <LossLog vault={vault} losses={losses} parties={parties} />

            {actions.activity.length > 0 && (
              <section className="card">
                <h2>Transactions sent from this browser</h2>
                <ul className="activity">
                  {actions.activity.map((step, i) => (
                    <li key={`${step.hash ?? step.label}-${i}`}>
                      <span>{step.label}</span>
                      {step.hash && (
                        <a href={txUrl(step.hash)} target="_blank" rel="noreferrer">
                          {short(step.hash)}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>

      <footer>
        Testnet only, unaudited. Per-depositor attribution works only when the issuer calls the vault: a plain asset
        clawback names nobody and is shared.{" "}
        <a href="https://github.com/bitnormie01/clawback-aware-vault" target="_blank" rel="noreferrer">
          Source
        </a>
      </footer>
    </>
  );
}

interface OtherVaultProps {
  wallet?: Signer;
  disabled: boolean;
  onOpen(id: string): void;
  onCreate(code: string): void;
}

/** Open someone else's vault, or make one for an asset the connected wallet issues. */
function OtherVault({ wallet, disabled, onOpen, onCreate }: OtherVaultProps) {
  const [id, setId] = useState("");
  const [code, setCode] = useState("CAV");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (StrKey.isValidContract(id)) onOpen(id);
  };
  return (
    <details className="other">
      <summary>Open another vault, or make one with your wallet</summary>
      <form onSubmit={submit}>
        <label>
          <span>Vault contract ID</span>
          <input value={id} placeholder="C…" spellCheck={false} onChange={(e) => setId(e.target.value.trim())} />
        </label>
        <button type="submit" disabled={!StrKey.isValidContract(id)}>
          Open
        </button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(code);
        }}
      >
        <label>
          <span>Test asset code your wallet will issue</span>
          <input value={code} maxLength={12} onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, ""))} />
        </label>
        <button type="submit" disabled={!wallet || disabled || code === ""}>
          {wallet ? "Create my vault" : "Connect a wallet first"}
        </button>
      </form>
      <p className="muted">
        Creating a vault turns on the revocable and clawback flags of your wallet's Testnet account.
      </p>
    </details>
  );
}
