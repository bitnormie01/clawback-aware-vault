import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

/** Anything that can sign for one account: a local key or a browser wallet. */
export interface Signer {
  readonly address: string;
  /** Takes a transaction envelope as base64 XDR and returns it with one more signature. */
  sign(envelope: string, passphrase: string): Promise<string>;
}

/** A key held in memory, for Testnet throwaway accounts. */
export function keypairSigner(secret: string): Signer {
  const keypair = Keypair.fromSecret(secret);
  return {
    address: keypair.publicKey(),
    async sign(envelope, passphrase) {
      const tx = TransactionBuilder.fromXdr(envelope, passphrase);
      tx.sign(keypair);
      return tx.toXdr();
    },
  };
}

export function newSecret(): string {
  return Keypair.random().secret();
}
