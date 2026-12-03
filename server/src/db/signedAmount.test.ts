import { describe, expect, it } from "vitest";
import { signedAmountOf } from "./signedAmount.js";

describe("signedAmountOf", () => {
  it("da vuelta el signo de los créditos sobre el monto guardado", () => {
    expect(signedAmountOf()).toEqual({ $multiply: ["$amount", { $cond: [{ $eq: ["$direction", "credit"] }, -1, 1] }] });
  });

  it("acepta un monto ya convertido", () => {
    const converted = { $multiply: ["$amount", 1000] };
    expect(signedAmountOf(converted).$multiply[0]).toBe(converted);
  });
});
