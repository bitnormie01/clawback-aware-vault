import { TESTNET, formatAmount, percentOf, type Loss } from "@clawback-vault/sdk";

export const short = (id: string): string => `${id.slice(0, 4)}…${id.slice(-4)}`;

export const txUrl = (hash: string): string => `${TESTNET.explorer}/tx/${hash}`;
export const contractUrl = (id: string): string => `${TESTNET.explorer}/contract/${id}`;
export const accountUrl = (id: string): string => `${TESTNET.explorer}/account/${id}`;

export const when = (timestamp: number): string =>
  new Date(timestamp * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export interface LossView {
  seq: number;
  /** Set when the issuer named a depositor. */
  holder?: string;
  amount: string;
  /** What every other depositor lost. */
  others: string;
  /** What each depositor would have lost had nobody been named. */
  ifShared: string;
  forViewer: "charged" | "shared" | "untouched";
}

/** How one log entry reads to `viewer`. */
export function describeLoss(loss: Loss, viewer: string | undefined, code: string): LossView {
  const share = percentOf(loss.amount, loss.assetsBefore);
  return {
    seq: loss.seq,
    holder: loss.holder,
    amount: `${formatAmount(loss.amount)} ${code}`,
    others: loss.holder ? "nothing" : `${share} of their position`,
    ifShared: share,
    forViewer: loss.holder === undefined ? "shared" : loss.holder === viewer ? "charged" : "untouched",
  };
}
