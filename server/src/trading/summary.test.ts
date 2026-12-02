import { describe, expect, it } from "vitest";
import { baseScenarioFiles } from "../testing/tradingFixtures.js";
import { orderSameSecond } from "./chronology.js";
import { classifyRow } from "./classify.js";
import { parseExportFile } from "./exportFile.js";
import { buildTradingSummary, tradeSide, type TradingEntryInput } from "./summary.js";

const baseEntries = (): TradingEntryInput[] =>
  Object.entries(baseScenarioFiles()).flatMap(([nombre, text]) => {
    const { cuenta, filas } = parseExportFile(nombre, text);
    const orden = orderSameSecond(filas);
    return filas.map((fila, index) => ({
      id: `${cuenta}-${fila.posicion}`,
      cuenta,
      fecha: fila.fecha,
      orden: orden[index],
      tipo: fila.tipo,
      detalle: fila.detalle,
      monto: fila.monto,
      saldo: fila.saldo,
      activo: fila.activo,
      simbolo: fila.simbolo,
      categoria: classifyRow(cuenta, fila.tipo),
    }));
  });

const YEAR_2026 = { desde: "2026-01-01", hasta: "2026-12-31" };

const extraEntry = (patch: Partial<TradingEntryInput>): TradingEntryInput => ({
  id: "extra",
  cuenta: "fund",
  fecha: new Date("2026-07-01T00:00:00Z"),
  orden: 0,
  tipo: "Deposit",
  detalle: "",
  monto: 0,
  saldo: null,
  activo: "USDT",
  simbolo: null,
  categoria: "deposito",
  ...patch,
});

describe("buildTradingSummary", () => {
  it("da los números del escenario base", () => {
    const summary = buildTradingSummary(baseEntries(), YEAR_2026);
    expect(summary).toMatchObject({
      desde: "2026-01-01",
      hasta: "2026-12-31",
      anios: ["2026"],
      movimientos: 19,
      inicio: 0,
      pusiste: 1500,
      sacaste: 1435,
      queda: 0,
      resultado: -65,
      componentes: {
        ganados: 50,
        perdidos: -20,
        liquidaciones: -300,
        comisiones: -4,
        funding: -1,
        regalos: 10,
        copy: 200,
      },
      trades: { total: 3, ganados: 1, perdidos: 1, liquidados: 1, gananciaPromedio: 50, perdidaPromedio: -160 },
      avisos: { desconocidos: 0 },
    });
    expect(summary.trades.peor).toMatchObject({ moneda: "SOL", resultado: -300, fecha: "2026-06-09" });
    expect(summary.porMoneda).toEqual([
      { moneda: "SOL", trades: 1, ganados: 0, resultadoTrades: -300, costos: 0, total: -300 },
      { moneda: "ETH", trades: 1, ganados: 0, resultadoTrades: -20, costos: 0, total: -20 },
      { moneda: "BTC", trades: 1, ganados: 1, resultadoTrades: 50, costos: -5, total: 45 },
    ]);
    const c = summary.componentes;
    const sum = c.copy + c.ganados + c.perdidos + c.liquidaciones + c.comisiones + c.funding + c.regalos;
    expect(Math.abs(sum - summary.resultado)).toBeLessThan(0.005);
  });

  it("ordena los trades de la más nueva a la más vieja", () => {
    const { lista } = buildTradingSummary(baseEntries(), YEAR_2026).trades;
    expect(lista.map((t) => [t.moneda, t.fecha, t.lado, t.estado])).toEqual([
      ["ETH", "2026-06-10", "long", "perdido"],
      ["SOL", "2026-06-09", "long", "liquidado"],
      ["BTC", "2026-06-02", "long", "ganado"],
    ]);
  });

  it("ignora las filas VST", () => {
    const entries = baseEntries();
    const withoutVst = entries.filter((e) => e.activo === "USDT");
    expect(entries.length).toBeGreaterThan(withoutVst.length);
    expect(buildTradingSummary(entries, YEAR_2026)).toEqual(buildTradingSummary(withoutVst, YEAR_2026));
  });

  it("resume un período de junio", () => {
    const summary = buildTradingSummary(baseEntries(), { desde: "2026-06-01", hasta: "2026-06-30" });
    expect(summary).toMatchObject({ inicio: 0, pusiste: 500, sacaste: 235, resultado: -265 });
    expect(summary.componentes.copy).toBe(0);
  });

  it("arranca con el saldo previo cuando no es cero", () => {
    const summary = buildTradingSummary(baseEntries(), { desde: "2026-06-03", hasta: "2026-12-31" });
    expect(summary).toMatchObject({ inicio: 545, sacaste: 235, resultado: -310 });
    expect(summary.componentes.copy).toBe(0);
  });

  it("deja en el copy los depósitos sin trades", () => {
    const summary = buildTradingSummary(baseEntries(), { desde: "2026-02-01", hasta: "2026-03-31" });
    expect(summary.pusiste).toBe(1000);
    expect(summary.trades.total).toBe(0);
    expect(summary.trades.peor).toBeNull();
    expect(summary.trades.gananciaPromedio).toBeNull();
    expect(summary.trades.perdidaPromedio).toBeNull();
    expect(summary.porMoneda).toEqual([]);
    expect(summary.componentes.copy).toBe(-1000);
  });

  it("respeta la frontera de año en hora de Argentina", () => {
    const entries = [
      ...baseEntries(),
      extraEntry({ fecha: new Date("2027-01-01T05:00:00+08:00"), monto: 40, saldo: 40 }),
    ];
    const in2026 = buildTradingSummary(entries, YEAR_2026);
    const in2027 = buildTradingSummary(entries, { desde: "2027-01-01", hasta: "2027-12-31" });
    expect(in2026.pusiste).toBe(1540);
    expect(in2027.pusiste).toBe(0);
    expect(in2027.movimientos).toBe(0);
  });

  it("da ceros en un período sin filas", () => {
    const summary = buildTradingSummary(baseEntries(), { desde: "2025-01-01", hasta: "2025-12-31" });
    expect(summary).toMatchObject({
      movimientos: 0,
      inicio: 0,
      pusiste: 0,
      sacaste: 0,
      queda: 0,
      resultado: 0,
      anios: ["2026"],
    });
    expect(summary.componentes).toEqual({
      copy: 0,
      ganados: 0,
      perdidos: 0,
      liquidaciones: 0,
      comisiones: 0,
      funding: 0,
      regalos: 0,
    });
    expect(summary.trades).toEqual({
      total: 0,
      ganados: 0,
      perdidos: 0,
      liquidados: 0,
      gananciaPromedio: null,
      perdidaPromedio: null,
      peor: null,
      lista: [],
    });
    expect(summary.porMoneda).toEqual([]);
  });

  it("desempata el saldo por orden aunque la fila venga primera", () => {
    const at = new Date("2026-07-01T00:00:00Z");
    const entries = [
      extraEntry({ id: "b", cuenta: "perp_usdt", fecha: at, orden: 1, tipo: "Transfer", categoria: "interno", monto: 5, saldo: 9 }),
      extraEntry({ id: "a", cuenta: "perp_usdt", fecha: at, orden: 0, tipo: "Transfer", categoria: "interno", monto: 4, saldo: 4 }),
    ];
    const summary = buildTradingSummary(entries, YEAR_2026);
    expect(summary.queda).toBe(9);
  });

  it("cuenta las filas desconocidas y deja su monto en el copy", () => {
    const entries = baseEntries();
    entries.push(
      extraEntry({
        id: "unknown",
        cuenta: "perp_usdt",
        fecha: new Date("2026-07-01T00:00:00Z"),
        tipo: "Insurance Fund",
        categoria: "desconocido",
        monto: 7,
        saldo: 7,
      }),
    );
    const summary = buildTradingSummary(entries, YEAR_2026);
    expect(summary.avisos.desconocidos).toBe(1);
    expect(summary.queda).toBe(7);
    expect(summary.resultado).toBe(-58);
    expect(summary.componentes.copy).toBe(207);
  });
});

describe("tradeSide", () => {
  it("lee el lado del detalle", () => {
    expect(tradeSide("Close Long")).toBe("long");
    expect(tradeSide("Sell Short")).toBe("short");
    expect(tradeSide("Long Liquidation")).toBe("long");
    expect(tradeSide("Bonus")).toBeNull();
  });
});
