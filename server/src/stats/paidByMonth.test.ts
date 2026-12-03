import { describe, expect, it } from "vitest";
import { paidByMonth, type PaidStatement } from "./paidByMonth.js";

const statement = (patch: Partial<PaidStatement>): PaidStatement => ({
  issuer: "icbc",
  closingDate: "2026-10-29",
  dueDate: "2026-11-11",
  saldoArs: 1_000,
  saldoUsd: 0,
  uploadedAt: "2026-11-03T10:00:00.000Z",
  ...patch,
});

describe("paidByMonth", () => {
  it("suma el saldo de cada resumen en el mes en que vence", () => {
    const statements = [
      statement({ saldoArs: 2_000 }),
      statement({ issuer: "visa_signature", dueDate: "2026-11-05", saldoArs: 500.255 }),
      statement({ closingDate: "2026-11-26", dueDate: "2026-12-10", saldoArs: 700 }),
    ];
    expect(paidByMonth(statements, "ARS")).toEqual([
      { month: "2026-11", total: 2_500.26, count: 2 },
      { month: "2026-12", total: 700, count: 1 },
    ]);
  });

  it("sin vencimiento usa el cierre más los días habituales", () => {
    expect(paidByMonth([statement({ closingDate: "2026-08-27", dueDate: null })], "ARS"))
      .toEqual([{ month: "2026-09", total: 1_000, count: 1 }]);
  });

  it("en dólares suma el saldo en dólares y deja afuera los resúmenes sin dólares", () => {
    const statements = [statement({ saldoUsd: 32.01 }), statement({ issuer: "visa_signature", saldoUsd: 0 })];
    expect(paidByMonth(statements, "USD")).toEqual([{ month: "2026-11", total: 32.01, count: 1 }]);
  });

  it("un saldo a favor no cuenta como pagado", () => {
    expect(paidByMonth([statement({ saldoArs: -300 })], "ARS")).toEqual([]);
  });

  it("de un resumen subido dos veces cuenta solo el último", () => {
    const statements = [
      statement({ saldoArs: 900, uploadedAt: "2026-11-01T10:00:00.000Z" }),
      statement({ saldoArs: 1_000, uploadedAt: "2026-11-03T10:00:00.000Z" }),
    ];
    expect(paidByMonth(statements, "ARS")).toEqual([{ month: "2026-11", total: 1_000, count: 1 }]);
  });

  it("deja afuera los resúmenes sin cierre ni vencimiento", () => {
    expect(paidByMonth([statement({ closingDate: null, dueDate: null })], "ARS")).toEqual([]);
  });
});
