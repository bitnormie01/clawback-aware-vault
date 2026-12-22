import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount, percentOf } from "../src/amounts.js";

describe("amounts", () => {
  it("parses to 7-decimal units", () => {
    expect(parseAmount("1000")).toBe(10_000_000_000n);
    expect(parseAmount(" 0.0000001 ")).toBe(1n);
    expect(parseAmount("12.")).toBe(120_000_000n);
  });

  it.each(["", "-1", "1e3", "1,000", "0.00000001", "abc"])("refuses %j", (text) => {
    expect(() => parseAmount(text)).toThrow();
  });

  it("formats with separators and no trailing zeros", () => {
    expect(formatAmount(10_000_000_000n)).toBe("1,000");
    expect(formatAmount(125_000_000n)).toBe("12.5");
    expect(formatAmount(-1n)).toBe("-0.0000001");
  });

  it("states a part as a percentage", () => {
    expect(percentOf(200n, 1_000n)).toBe("20%");
    expect(percentOf(1n, 3n)).toBe("33.33%");
    expect(percentOf(1n, 1_000n)).toBe("0.1%");
    expect(percentOf(1n, 0n)).toBe("0%");
  });
});
