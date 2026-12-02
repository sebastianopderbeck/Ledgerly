import { describe, expect, it } from "vitest";
import { baseScenarioFiles } from "../testing/tradingFixtures.js";
import { orderSameSecond } from "./chronology.js";
import { EXPORT_FILE_NAMES, parseExportFile } from "./exportFile.js";
import type { ParsedRow } from "./types.js";

type RowInput = {
  at: string;
  tipo: string;
  monto: number;
  saldo: number | null;
  activo?: string;
};

const buildRows = (
  oldestFirst: RowInput[],
  fileOrder?: number[],
): ParsedRow[] => {
  const ordered = fileOrder
    ? fileOrder.map((index) => oldestFirst[index])
    : [...oldestFirst].reverse();
  return ordered.map((row, posicion) => ({
    fecha: new Date(`${row.at}Z`),
    tipo: row.tipo,
    detalle: "",
    monto: row.monto,
    saldo: row.saldo,
    activo: row.activo ?? "USDT",
    simbolo: null,
    uid: null,
    posicion,
  }));
};

describe("orderSameSecond", () => {
  it("lets the balance chain beat the file order in the base scenario", () => {
    const filas = parseExportFile(
      EXPORT_FILE_NAMES.fund,
      baseScenarioFiles()[EXPORT_FILE_NAMES.fund],
    ).filas;
    const ordenes = orderSameSecond(filas);
    const ordenDe = (tipo: string, hora: string) => {
      const index = filas.findIndex(
        (fila) =>
          fila.tipo === tipo &&
          fila.activo === "USDT" &&
          fila.fecha.toISOString().includes(hora),
      );
      return ordenes[index];
    };
    expect(ordenDe("Transfer in", "2026-05-01T01:01:00")).toBe(0);
    expect(ordenDe("Withdraw", "2026-05-01T01:01:00")).toBe(1);
    expect(ordenDe("Transfer in", "2026-06-12T01:00:00")).toBe(0);
    expect(ordenDe("Withdraw", "2026-06-12T01:00:00")).toBe(1);
  });

  it("gives 0 to a row alone in its second", () => {
    const filas = buildRows([
      { at: "2026-01-01T10:00:00", tipo: "Deposit", monto: 10, saldo: 10 },
      { at: "2026-01-01T10:00:01", tipo: "Deposit", monto: 5, saldo: 15 },
    ]);
    expect(orderSameSecond(filas)).toEqual([0, 0]);
  });

  it("resolves a group whose last balance row comes first in the file", () => {
    const oldestFirst: RowInput[] = [
      { at: "2026-01-01T10:00:00", tipo: "Deposit", monto: 100, saldo: 100 },
      { at: "2026-01-01T10:01:00", tipo: "A", monto: 50, saldo: 150 },
      { at: "2026-01-01T10:01:00", tipo: "B", monto: -20, saldo: 130 },
      { at: "2026-01-01T10:01:00", tipo: "C", monto: 5, saldo: 135 },
    ];
    const filas = buildRows(oldestFirst, [3, 0, 2, 1]);
    const ordenes = orderSameSecond(filas);
    const byTipo = Object.fromEntries(
      filas.map((fila, index) => [fila.tipo, ordenes[index]]),
    );
    expect(byTipo).toEqual({ Deposit: 0, A: 0, B: 1, C: 2 });
  });

  it("keeps each asset in its own chain when two assets share the second", () => {
    const oldestFirst: RowInput[] = [
      {
        at: "2026-01-01T10:00:00",
        tipo: "VST in",
        monto: 100000,
        saldo: 100000,
        activo: "VST",
      },
      {
        at: "2026-01-01T10:00:00",
        tipo: "USDT in",
        monto: 1000,
        saldo: 1000,
        activo: "USDT",
      },
      {
        at: "2026-01-01T10:00:00",
        tipo: "VST out",
        monto: -100000,
        saldo: 0,
        activo: "VST",
      },
      {
        at: "2026-01-01T10:00:00",
        tipo: "USDT out",
        monto: -1000,
        saldo: 0,
        activo: "USDT",
      },
    ];
    const filas = buildRows(oldestFirst, [3, 2, 1, 0]);
    const ordenes = orderSameSecond(filas);
    const byTipo = Object.fromEntries(
      filas.map((fila, index) => [fila.tipo, ordenes[index]]),
    );
    expect(byTipo).toEqual({
      "VST in": 0,
      "VST out": 1,
      "USDT in": 0,
      "USDT out": 1,
    });
  });

  it("starts a group at the top of the file with the row no other row feeds", () => {
    const oldestFirst: RowInput[] = [
      { at: "2026-01-01T10:00:00", tipo: "A", monto: 100, saldo: 100 },
      { at: "2026-01-01T10:00:00", tipo: "B", monto: -40, saldo: 60 },
      { at: "2026-01-01T10:00:00", tipo: "C", monto: 10, saldo: 70 },
    ];
    const filas = buildRows(oldestFirst, [1, 2, 0]);
    const ordenes = orderSameSecond(filas);
    const byTipo = Object.fromEntries(
      filas.map((fila, index) => [fila.tipo, ordenes[index]]),
    );
    expect(byTipo).toEqual({ A: 0, B: 1, C: 2 });
  });

  it("falls back to the reverse file order when the chain is ambiguous", () => {
    const filas = buildRows([
      {
        at: "2026-01-01T10:00:00",
        tipo: "From application",
        monto: 100,
        saldo: 100,
      },
      {
        at: "2026-01-01T10:00:00",
        tipo: "From application",
        monto: 100,
        saldo: 100,
      },
    ]);
    expect(orderSameSecond(filas)).toEqual([1, 0]);
  });

  it("falls back to the reverse file order when a balance is null", () => {
    const filas = buildRows([
      { at: "2026-01-01T10:00:00", tipo: "A", monto: 100, saldo: 100 },
      { at: "2026-01-01T10:00:00", tipo: "B", monto: 10, saldo: null },
      { at: "2026-01-01T10:00:00", tipo: "C", monto: 10, saldo: 120 },
    ]);
    expect(orderSameSecond(filas)).toEqual([2, 1, 0]);
  });
});
