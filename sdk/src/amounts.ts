/** Fixed-point amounts as bigint. Stellar classic assets have 7 decimals. */

export const ASSET_DECIMALS = 7;

const PATTERN = /^(\d+)(?:\.(\d*))?$/;

/** "12.5" with 7 decimals is 125000000n. Throws on anything but a plain positive number. */
export function parseAmount(text: string, decimals: number = ASSET_DECIMALS): bigint {
  const match = PATTERN.exec(text.trim());
  if (!match) throw new Error(`"${text}" is not an amount`);
  const [, whole, fraction = ""] = match;
  if (fraction.length > decimals) throw new Error(`At most ${decimals} decimal places`);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

/** 125000000n with 7 decimals is "12.5". Trailing zeros are dropped. */
export function formatAmount(units: bigint, decimals: number = ASSET_DECIMALS): string {
  const sign = units < 0n ? "-" : "";
  const abs = units < 0n ? -units : units;
  const scale = 10n ** BigInt(decimals);
  const whole = (abs / scale).toLocaleString("en-US");
  const fraction = (abs % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${sign}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** `part` as a percentage of `whole`, to two decimals. */
export function percentOf(part: bigint, whole: bigint): string {
  if (whole <= 0n) return "0%";
  const hundredths = (part * 10_000n) / whole;
  const fraction = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${hundredths / 100n}${fraction ? `.${fraction}` : ""}%`;
}
