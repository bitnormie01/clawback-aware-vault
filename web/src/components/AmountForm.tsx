import { formatAmount, parseAmount } from "@clawback-vault/sdk";
import { useState, type FormEvent } from "react";

interface Props {
  label: string;
  code: string;
  action: string;
  /** Offered by the "max" button. */
  max?: bigint;
  disabled?: boolean;
  onSubmit(units: bigint): Promise<void> | void;
}

/** One amount field and its button. */
export function AmountForm({ label, code, action, max, disabled, onSubmit }: Props) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    let units: bigint;
    try {
      units = parseAmount(text);
      if (units === 0n) throw new Error("Enter an amount above zero");
    } catch (err) {
      setProblem((err as Error).message);
      return;
    }
    setProblem(undefined);
    setText("");
    void onSubmit(units);
  };

  return (
    <form className="amount" onSubmit={submit}>
      <label>
        <span>
          {label} <small>({code})</small>
        </span>
        <span className="field">
          <input inputMode="decimal" placeholder="0" value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} />
          {max !== undefined && (
            <button type="button" className="max" disabled={disabled} onClick={() => setText(formatAmount(max).replaceAll(",", ""))}>
              max
            </button>
          )}
        </span>
      </label>
      <button type="submit" disabled={disabled || text === ""}>
        {action}
      </button>
      {problem && <p className="problem">{problem}</p>}
    </form>
  );
}
