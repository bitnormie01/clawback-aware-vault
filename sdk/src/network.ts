import { Networks } from "@stellar/stellar-sdk";

export interface Network {
  rpcUrl: string;
  horizonUrl: string;
  passphrase: string;
  explorer: string;
}

/** The only network this project is built for. */
export const TESTNET: Network = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  passphrase: Networks.TESTNET,
  explorer: "https://stellar.expert/explorer/testnet",
};
