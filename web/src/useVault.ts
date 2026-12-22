/** The vault on screen, and the one-at-a-time runner for actions against it. */
import {
  Chain,
  VaultError,
  readLosses,
  readPosition,
  readVault,
  type Loss,
  type Position,
  type Progress,
  type Step,
  type VaultInfo,
} from "@clawback-vault/sdk";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadActivity, saveActivity } from "./lib/store.js";

export const chain = new Chain();

export interface VaultState {
  vault?: VaultInfo;
  losses: Loss[];
  positions: Record<string, Position>;
  loading: boolean;
}

export interface Failure {
  message: string;
  hash?: string;
}

export interface Actions {
  /** What is running now, if anything. */
  busy?: string;
  failure?: Failure;
  activity: Step[];
  dismiss(): void;
  run(label: string, action: (progress: Progress) => Promise<void>): Promise<void>;
}

export function toFailure(err: unknown): Failure {
  if (err instanceof VaultError) return { message: err.message, hash: err.hash };
  return { message: err instanceof Error ? err.message : String(err) };
}

/** Loads `id`, its loss log and the positions of `holders`; `refresh` reloads all three. */
export function useVault(id: string | undefined, holders: string[]) {
  const [state, setState] = useState<VaultState>({ losses: [], positions: {}, loading: false });
  const [error, setError] = useState<Failure>();
  const holderKey = holders.join(",");
  // only the newest load may write the state
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    if (!id) {
      setState({ losses: [], positions: {}, loading: false });
      return;
    }
    setState((s) => ({ ...(s.vault?.id === id ? s : { losses: [], positions: {} }), loading: true }));
    try {
      const vault = await readVault(chain, id);
      const [losses, positions] = await Promise.all([
        readLosses(chain, id),
        Promise.all(holderKey.split(",").filter(Boolean).map((address) => readPosition(chain, vault, address))),
      ]);
      if (run !== latest.current) return;
      setState({ vault, losses, positions: Object.fromEntries(positions.map((p) => [p.address, p])), loading: false });
      setError(undefined);
    } catch (err) {
      if (run !== latest.current) return;
      setState({ losses: [], positions: {}, loading: false });
      setError(toFailure(err));
    }
  }, [id, holderKey]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, error, refresh };
}

export function useActions(vault: string | undefined, refresh: () => Promise<void>): Actions {
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<Failure>();
  const [activity, setActivity] = useState<Step[]>([]);
  const running = useRef(false);

  useEffect(() => {
    setActivity(vault ? loadActivity(vault) : []);
    setFailure(undefined);
  }, [vault]);

  const run = useCallback<Actions["run"]>(
    async (label, action) => {
      if (running.current) return;
      running.current = true;
      setBusy(label);
      setFailure(undefined);
      const steps: Step[] = [];
      try {
        await action((step) => {
          steps.unshift(step);
          setBusy(`${label}: ${step.label.toLowerCase()} done`);
        });
      } catch (err) {
        setFailure(toFailure(err));
      }
      if (vault) {
        const next = [...steps, ...loadActivity(vault)];
        saveActivity(vault, next);
        setActivity(next);
      }
      await refresh();
      running.current = false;
      setBusy(undefined);
    },
    [vault, refresh],
  );

  return { busy, failure, activity, dismiss: () => setFailure(undefined), run };
}
