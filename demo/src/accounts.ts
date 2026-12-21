import { Keypair } from "@stellar/stellar-sdk";
import { ChainError } from "./errors.js";
import { type Sleep, realSleep } from "./soroban.js";

/** The slice of rpc.Server that funds a testnet account through friendbot. */
export interface FunderLike {
  fundAddress(address: string): Promise<unknown>;
}

/** A fresh throwaway keypair, held in memory for this run only. */
export function newKeypair(): Keypair {
  return Keypair.random();
}

/** Funds an account, retrying once after 2 s; a second failure throws ChainError kind "fund". */
export async function fundAccount(funder: FunderLike, publicKey: string, sleep: Sleep = realSleep): Promise<void> {
  try {
    await funder.fundAddress(publicKey);
    return;
  } catch {
    await sleep(2_000);
  }
  try {
    await funder.fundAddress(publicKey);
  } catch (err) {
    throw new ChainError({
      kind: "fund",
      message: `friendbot could not fund ${publicKey}: ${err instanceof Error ? err.message : String(err)}`,
      hint: "fund the account through Lab (https://lab.stellar.org) and run again",
    });
  }
}
