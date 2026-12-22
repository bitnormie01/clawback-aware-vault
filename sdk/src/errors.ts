/** Turns contract, host and transaction failures into one error with a plain message. */

export class VaultError extends Error {
  readonly code?: number;
  readonly hash?: string;

  constructor(message: string, detail: { code?: number; hash?: string } = {}) {
    super(message);
    this.name = "VaultError";
    this.code = detail.code;
    this.hash = detail.hash;
  }
}

/** The vault's own codes (contracts/vault/src/error.rs). */
export const HOLDER_NOT_AUTHORIZED = 4;

/**
 * Contract error codes. 1-4 are the vault's, 6-13 the Stellar Asset Contract's,
 * 100s and 400s come from the OpenZeppelin token and vault modules.
 */
export const CONTRACT_ERRORS: Readonly<Record<number, string>> = {
  1: "The amount cannot be negative.",
  2: "This holder has nothing in the vault to claw back.",
  3: "That is more than this holder's position.",
  4: "The asset does not authorise this account: the issuer froze it, or it has no trustline.",
  6: "The account does not exist.",
  8: "The amount cannot be negative.",
  9: "The asset allowance is too small.",
  10: "The asset balance is too small, or it was created before the issuer enabled clawback.",
  11: "The issuer has frozen this account for the asset.",
  13: "The account has no trustline for this asset.",
  100: "Not enough vault shares.",
  101: "The share allowance is too small.",
  407: "That is more than the holder can withdraw.",
  408: "That is more shares than the holder has.",
  411: "The amount is too small to mint a share.",
  412: "Those shares are worth nothing.",
};

/** Reads a simulation or submission failure message. */
export function explainFailure(message: string): VaultError {
  const match = /Error\(Contract, #(\d+)\)/.exec(message);
  if (match) {
    const code = Number(match[1]);
    return new VaultError(CONTRACT_ERRORS[code] ?? `The contract refused with error ${code}.`, { code });
  }
  if (message.includes("Error(Auth")) {
    return new VaultError("A required signature is missing: this action belongs to another account.");
  }
  if (message.includes("Error(Storage, MissingValue)")) {
    return new VaultError("No such contract on this network. Testnet may have been reset.");
  }
  return new VaultError(message.split("\n")[0]);
}
