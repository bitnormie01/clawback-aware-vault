export type ChainErrorKind = "vault" | "sac" | "tx" | "fund" | "order";

export interface ChainErrorInit {
  kind: ChainErrorKind;
  message: string;
  code?: number;
  hash?: string;
  hint?: string;
}

/** Thrown by every Chain implementation, real or fake. */
export class ChainError extends Error {
  readonly kind: ChainErrorKind;
  readonly code?: number;
  readonly hash?: string;
  readonly hint?: string;

  constructor(init: ChainErrorInit) {
    super(init.message);
    this.name = "ChainError";
    this.kind = init.kind;
    this.code = init.code;
    this.hash = init.hash;
    this.hint = init.hint;
  }
}

/** Stops the scenario at a named step. */
export class DemoStop extends Error {
  readonly step: string;
  readonly reason: string;
  readonly hint?: string;

  constructor(step: string, reason: string, hint?: string) {
    super(`Stopped at ${step}: ${reason}`);
    this.name = "DemoStop";
    this.step = step;
    this.reason = reason;
    this.hint = hint;
  }
}

export const VAULT_ERROR_NAMES: Readonly<Record<number, string>> = {
  1: "AmountNotPositive",
  2: "ZeroShares",
  3: "InsufficientShares",
  4: "NothingToClaw",
  5: "ExceedsPosition",
  6: "MathOverflow",
};

export function vaultErrorName(code: number): string {
  return VAULT_ERROR_NAMES[code] ?? `Unknown(${code})`;
}

export function sacErrorHint(code: number): string | undefined {
  if (code === 10) {
    return "balance isn't clawbackable: clawback was enabled after the vault's balance existed";
  }
  return undefined;
}

/** Turns anything thrown during a step into a DemoStop naming that step. */
export function stopFrom(step: string, err: unknown): DemoStop {
  if (err instanceof DemoStop) {
    return err;
  }
  if (err instanceof ChainError) {
    switch (err.kind) {
      case "vault":
        return new DemoStop(step, vaultErrorName(err.code ?? 0), err.hint);
      case "sac":
        return new DemoStop(step, `SAC error ${err.code ?? 0}`, err.hint ?? sacErrorHint(err.code ?? 0));
      case "tx":
        return new DemoStop(step, err.hash ? `transaction ${err.hash} failed: ${err.message}` : `transaction failed: ${err.message}`, err.hint);
      case "fund":
        return new DemoStop(step, `funding failed: ${err.message}`, err.hint);
      case "order":
        return new DemoStop(step, `called out of order: ${err.message}`, err.hint);
    }
  }
  return new DemoStop(step, err instanceof Error ? err.message : String(err));
}
