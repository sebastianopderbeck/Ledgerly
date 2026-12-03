import { describe, expect, it } from "vitest";
import { dedupeStatements } from "./dedupeStatements.js";

describe("dedupeStatements", () => {
  it("de un mismo cierre de la misma tarjeta se queda con el último subido", () => {
    const viejo = { issuer: "icbc", closingDate: "2026-10-29", uploadedAt: "2026-11-01T10:00:00.000Z", id: "viejo" };
    const nuevo = { issuer: "icbc", closingDate: "2026-10-29", uploadedAt: "2026-11-03T10:00:00.000Z", id: "nuevo" };
    const otraTarjeta = { issuer: "visa_signature", closingDate: "2026-10-29", uploadedAt: "2026-11-01T10:00:00.000Z", id: "visa" };
    expect(dedupeStatements([viejo, nuevo, otraTarjeta]).map(({ id }) => id)).toEqual(["nuevo", "visa"]);
  });

  it("no junta resúmenes sin cierre", () => {
    const a = { issuer: "icbc", closingDate: null, uploadedAt: "2026-11-01T10:00:00.000Z" };
    const b = { issuer: "icbc", closingDate: null, uploadedAt: "2026-11-02T10:00:00.000Z" };
    expect(dedupeStatements([a, b])).toHaveLength(2);
  });
});
