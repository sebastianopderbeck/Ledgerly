import { describe, expect, it } from "vitest";
import { monthlyTradingFlows, tradingFlowDates } from "./flows.js";
import type { TradingEntryInput } from "./summary.js";

const entry = (patch: Partial<TradingEntryInput>): TradingEntryInput => ({
  id: "fila",
  cuenta: "fund",
  fecha: new Date("2026-03-10T15:00:00Z"),
  orden: 0,
  tipo: "Deposit",
  detalle: "",
  monto: 100,
  saldo: null,
  activo: "USDT",
  simbolo: null,
  categoria: "deposito",
  ...patch,
});

const MEP = new Map([["2026-03-10", 1_000], ["2026-03-20", 1_100], ["2026-04-30", 1_200]]);

describe("tradingFlowDates", () => {
  it("da los días en hora de Argentina de los depósitos y retiros en USDT, sin repetir", () => {
    const entries = [
      entry({ id: "a" }),
      entry({ id: "b", fecha: new Date("2026-03-10T20:00:00Z") }),
      entry({ id: "c", fecha: new Date("2026-05-01T01:00:00Z"), monto: -50, categoria: "retiro", tipo: "Withdraw" }),
      entry({ id: "d", fecha: new Date("2026-03-15T12:00:00Z"), categoria: "trade", tipo: "Realized PnL" }),
      entry({ id: "e", fecha: new Date("2026-03-16T12:00:00Z"), activo: "VST" }),
    ];
    expect(tradingFlowDates(entries)).toEqual(["2026-03-10", "2026-04-30"]);
  });
});

describe("monthlyTradingFlows", () => {
  it("suma por mes lo que pusiste menos lo que sacaste, en pesos al MEP de cada día", () => {
    const entries = [
      entry({ id: "a", monto: 100 }),
      entry({ id: "b", fecha: new Date("2026-03-20T12:00:00Z"), monto: -40, categoria: "retiro", tipo: "Withdraw" }),
      entry({ id: "c", fecha: new Date("2026-05-01T01:00:00Z"), monto: -50, categoria: "retiro", tipo: "Withdraw" }),
    ];
    expect(monthlyTradingFlows(entries, MEP)).toEqual([
      { mes: "2026-03", ars: 56_000 },
      { mes: "2026-04", ars: -60_000 },
    ]);
  });

  it("ignora trades, comisiones, movimientos internos y otras monedas", () => {
    const entries = [
      entry({ id: "a", monto: 100 }),
      entry({ id: "b", categoria: "trade", tipo: "Realized PnL", monto: 30 }),
      entry({ id: "c", categoria: "interno", tipo: "Transfer in", monto: 500 }),
      entry({ id: "d", activo: "VST", monto: 100_000 }),
    ];
    expect(monthlyTradingFlows(entries, MEP)).toEqual([{ mes: "2026-03", ars: 100_000 }]);
  });

  it("sin el MEP de un día no inventa el monto", () => {
    const entries = [entry({ fecha: new Date("2026-06-01T15:00:00Z") })];
    expect(() => monthlyTradingFlows(entries, MEP)).toThrow("Falta el MEP del 2026-06-01");
  });

  it("sin depósitos ni retiros no devuelve meses", () => {
    expect(monthlyTradingFlows([entry({ categoria: "trade", tipo: "Realized PnL" })], MEP)).toEqual([]);
  });
});
