import { describe, expect, it } from "vitest";
import { paidByMonth, paidInUsd, paidMonths, type PaidStatement } from "./paidByMonth.js";

const statement = (patch: Partial<PaidStatement>): PaidStatement => ({
  issuer: "icbc",
  closingDate: "2026-03-20",
  dueDate: "2026-04-02",
  saldoArs: 1_000,
  saldoUsd: 0,
  uploadedAt: "2026-03-24T10:00:00.000Z",
  ...patch,
});

describe("paidByMonth", () => {
  it("suma el saldo de cada resumen en el mes en que vence", () => {
    const statements = [
      statement({ saldoArs: 2_000 }),
      statement({ issuer: "visa_signature", dueDate: "2026-04-06", saldoArs: 500.255 }),
      statement({ closingDate: "2026-04-20", dueDate: "2026-05-02", saldoArs: 700 }),
    ];
    expect(paidByMonth(statements, "ARS")).toEqual([
      { month: "2026-04", total: 2_500.26, count: 2 },
      { month: "2026-05", total: 700, count: 1 },
    ]);
  });

  it("sin vencimiento usa el cierre más los días habituales", () => {
    expect(paidByMonth([statement({ closingDate: "2026-01-15", dueDate: null })], "ARS"))
      .toEqual([{ month: "2026-01", total: 1_000, count: 1 }]);
  });

  it("en dólares suma el saldo en dólares y deja afuera los resúmenes sin dólares", () => {
    const statements = [statement({ saldoUsd: 45.5 }), statement({ issuer: "visa_signature", saldoUsd: 0 })];
    expect(paidByMonth(statements, "USD")).toEqual([{ month: "2026-04", total: 45.5, count: 1 }]);
  });

  it("un saldo a favor no cuenta como pagado", () => {
    expect(paidByMonth([statement({ saldoArs: -300 })], "ARS")).toEqual([]);
  });

  it("de un resumen subido dos veces cuenta solo el último", () => {
    const statements = [
      statement({ saldoArs: 900, uploadedAt: "2026-03-22T10:00:00.000Z" }),
      statement({ saldoArs: 1_000, uploadedAt: "2026-03-24T10:00:00.000Z" }),
    ];
    expect(paidByMonth(statements, "ARS")).toEqual([{ month: "2026-04", total: 1_000, count: 1 }]);
  });

  it("deja afuera los resúmenes sin cierre ni vencimiento", () => {
    expect(paidByMonth([statement({ closingDate: null, dueDate: null })], "ARS")).toEqual([]);
  });
});

describe("paidMonths", () => {
  it("junta los meses de pesos y de dólares, ordenados y sin repetir", () => {
    const ars = [{ month: "2026-04", total: 1, count: 1 }, { month: "2026-05", total: 1, count: 1 }];
    const usd = [{ month: "2026-03", total: 1, count: 1 }, { month: "2026-05", total: 1, count: 1 }];
    expect(paidMonths(ars, usd)).toEqual(["2026-03", "2026-04", "2026-05"]);
  });
});

describe("paidInUsd", () => {
  const ars = [{ month: "2026-04", total: 90_000, count: 2 }];
  const usd = [{ month: "2026-04", total: 12.5, count: 1 }, { month: "2026-05", total: 30, count: 1 }];

  it("pasa los pesos al oficial del mes y les suma los dólares", () => {
    const rates = new Map([["2026-04", 1_200], ["2026-05", 1_250]]);
    expect(paidInUsd(["2026-04", "2026-05"], ars, usd, rates)).toEqual([
      { month: "2026-04", totalArs: 90_000, rate: 1_200, totalUsd: 87.5 },
      { month: "2026-05", totalArs: 0, rate: 1_250, totalUsd: 30 },
    ]);
  });

  it("sin cotización no inventa el total en dólares", () => {
    expect(paidInUsd(["2026-04"], ars, usd, new Map())).toEqual([{ month: "2026-04", totalArs: 90_000, rate: null, totalUsd: null }]);
  });
});
