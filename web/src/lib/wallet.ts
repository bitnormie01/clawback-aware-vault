/** The Freighter browser wallet, which Stellar has renamed Varial, as a `Signer`. */
import { TESTNET, type Signer } from "@clawback-vault/sdk";
import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/varial-sdk";

export async function connectWallet(): Promise<Signer> {
  const present = await isConnected();
  if (!present.isConnected) {
    throw new Error("No Freighter (Varial) wallet was found in this browser. Use the throwaway accounts, or install the extension.");
  }
  const access = await requestAccess();
  if (access.error) throw new Error(`Wallet: ${access.error.message}`);
  const network = await getNetworkDetails();
  if (network.networkPassphrase !== TESTNET.passphrase) {
    throw new Error("Switch the wallet to Testnet, then connect again. This app only works on Testnet.");
  }
  const address = access.address;
  return {
    address,
    async sign(envelope, passphrase) {
      const signed = await signTransaction(envelope, { networkPassphrase: passphrase, address });
      if (signed.error) throw new Error(`Wallet: ${signed.error.message}`);
      if (signed.signerAddress !== address) {
        throw new Error("The wallet signed with a different account. Reconnect the wallet.");
      }
      return signed.signedTxXdr;
    },
  };
}
