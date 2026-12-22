/** What this browser remembers: the sandbox's throwaway keys and the transactions it sent. */
import type { Sandbox, Step } from "@clawback-vault/sdk";

const SANDBOX = "clawback-vault.sandbox";
const activityKey = (vault: string) => `clawback-vault.activity.${vault}`;

function read<T>(key: string): T | undefined {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
}

export const loadSandbox = (): Sandbox | undefined => read<Sandbox>(SANDBOX);
export const saveSandbox = (sandbox: Sandbox): void => localStorage.setItem(SANDBOX, JSON.stringify(sandbox));
export const forgetSandbox = (): void => localStorage.removeItem(SANDBOX);

export const loadActivity = (vault: string): Step[] => read<Step[]>(activityKey(vault)) ?? [];
export const saveActivity = (vault: string, steps: Step[]): void =>
  localStorage.setItem(activityKey(vault), JSON.stringify(steps.slice(0, 50)));
