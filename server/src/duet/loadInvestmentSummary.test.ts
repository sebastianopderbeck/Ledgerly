import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
vi.mock("../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../fx/instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn(),
  fetchBymaQuotes: vi.fn(),
}));
vi.mock("./marketCalendar.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./marketCalendar.js")>()),
  fetchMarketHolidays: vi.fn(),
}));
import { Types } from "mongoose";
import { investmentSummarySchema, type InvestmentSummary } from "@ledgerly/shared";
import { withDb } from "../testing/withDb.js";
import { InstrumentCloseModel, MacroSeriesModel, ManualAssetModel } from "../db/models.js";
import { fetchBymaQuotes, fetchInstrumentHistory, PriceSourceError } from "../fx/instrumentPrices.js";
import { controlOf, loadInvestmentSummary, summaryFileName } from "./loadInvestmentSummary.js";
import { fetchMarketHolidays } from "./marketCalendar.js";

withDb();

const AT = new Date("2026-12-22T21:05:00Z");
const USER_ID = new Types.ObjectId();
const OTHER_USER_ID = new Types.ObjectId();

const CIERRES = [
  { fecha: "2026-11-20", cierre: 80 }, { fecha: "2026-12-01", cierre: 100 },
  { fecha: "2026-12-15", cierre: 125 }, { fecha: "2026-12-21", cierre: 100 },
];

const quotes = (prices: Record<string, number>) => ({
  tomado: AT,
  cotizaciones: new Map(Object.entries(prices).map(([ticker, precio]) => [ticker, { precio, operado: true }])),
});

interface AssetInput {
  ticker: string;
  fuente?: string;
  clase?: string;
  moneda?: string;
  escala?: number;
  movimientos?: object[];
  userId?: Types.ObjectId;
}

const createHolding = ({
  ticker, fuente = "acciones", clase = "acciones", moneda = "ARS", escala = 1, movimientos = [], userId = USER_ID,
}: AssetInput) =>
  ManualAssetModel.create({
    userId, nombre: `Ahorro privado ${ticker}`, tipo: "inversion", moneda, clase,
    valuaciones: [{ fecha: "2026-12-01", monto: 7_654_321 * escala }],
    movimientos: [{ fecha: "2026-12-01", tipo: "aporte", monto: 7_654_300 * escala, cantidad: 76_543 * escala }, ...movimientos],
    instrumento: { ticker, fuente, cantidadInicial: 0, desde: "2026-12-01", ultimoPrecio: null, pendiente: false },
  });

const createManual = (nombre: string, clase: string | null, monto: number) =>
  ManualAssetModel.create({
    userId: USER_ID, nombre, tipo: "inversion", moneda: "ARS", clase, valuaciones: [{ fecha: "2026-12-01", monto }],
  });

const load = (): Promise<InvestmentSummary> => loadInvestmentSummary(USER_ID, AT);

beforeEach(async () => {
  vi.mocked(fetchInstrumentHistory).mockReset().mockResolvedValue(CIERRES);
  vi.mocked(fetchBymaQuotes).mockReset().mockResolvedValue(quotes({ GGAL: 110, YPFD: 90 }));
  vi.mocked(fetchMarketHolidays).mockReset().mockResolvedValue(new Set(["2026-12-25"]));
  await MacroSeriesModel.create([
    { serie: "usd_mep", fecha: "2026-12-01", valor: 1000 }, { serie: "usd_mep", fecha: "2026-12-21", valor: 1100 },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadInvestmentSummary", () => {
  it("arma el resumen de los activos que tiene hoy", async () => {
    await createHolding({ ticker: "GGAL" });
    const summary = await load();
    expect(summary).toMatchObject({ tipo: "inversiones", dia: "2026-12-22", generado: "2026-12-22T18:05:00-03:00", rueda: "si" });
    expect(summary.activos).toEqual([{
      ticker: "GGAL", clase: "acciones", fuente: "acciones", moneda: "ARS",
      precio: { fecha: "2026-12-22", hora: "18:05", esCierre: false, viejo: false },
      variacion: { dia: 10, semana: -12, mes: 37.5 },
      desdeLaCompra: { ars: 10, usd: 0 },
    }]);
    expect(summary.control).toBe(controlOf(summary.activos));
    expect(summaryFileName(summary.dia)).toBe("inversiones-2026-12-22.json");
  });

  it("se actualiza solo: un activo vendido entero deja de aparecer", async () => {
    await createHolding({ ticker: "GGAL", movimientos: [{ fecha: "2026-12-15", tipo: "retiro", monto: 5, cantidad: 76_543 }] });
    await createHolding({ ticker: "YPFD", movimientos: [{ fecha: "2026-12-15", tipo: "retiro", monto: 5, cantidad: 10 }] });
    expect((await load()).activos.map(({ ticker }) => ticker)).toEqual(["YPFD"]);
  });

  it("junta en uno los activos con el mismo ticker y no mira los de otro usuario", async () => {
    await createHolding({ ticker: "GGAL" });
    await createHolding({ ticker: "GGAL", escala: 2 });
    await createHolding({ ticker: "YPFD", userId: OTHER_USER_ID });
    expect((await load()).activos.map(({ ticker }) => ticker)).toEqual(["GGAL"]);
  });

  it("de un activo sin ticker solo sale la clase", async () => {
    await createManual("Fondo para la casa", "bonos", 500);
    await createManual("Otro fondo", "bonos", 500);
    await createManual("Sin clase", null, 500);
    await createManual("Ya cerrado", "cripto", 0);
    const summary = await load();
    expect(summary.sinTicker).toEqual(["bonos", "otra"]);
    expect(summary.activos).toEqual([]);
  });

  it("si una fuente falla, ese ticker queda sin precio y el resto sale igual", async () => {
    await createHolding({ ticker: "GGAL" });
    await createHolding({ ticker: "BTC", fuente: "cripto", clase: "cripto", moneda: "USD" });
    vi.mocked(fetchInstrumentHistory).mockImplementation(async (fuente) => {
      if (fuente === "cripto") throw new PriceSourceError("Binance no responde");
      return CIERRES;
    });
    const summary = await load();
    expect(summary.activos.map(({ ticker }) => ticker)).toEqual(["GGAL"]);
    expect(summary.sinPrecio).toEqual(["BTC"]);
  });

  it("usa los cierres propios de un CEDEAR sin historial y no guarda nada", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchBymaQuotes).mockResolvedValue(quotes({ TSM: 150 }));
    await createHolding({ ticker: "TSM", fuente: "cedears" });
    await InstrumentCloseModel.create([
      { fuente: "cedears", ticker: "TSM", fecha: "2026-12-01", cierre: 100 },
      { fuente: "cedears", ticker: "TSM", fecha: "2026-12-21", cierre: 120 },
    ]);
    expect((await load()).activos[0].variacion.dia).toBe(25);
    expect(await InstrumentCloseModel.countDocuments()).toBe(2);
  });
});

describe("privacidad del archivo", () => {
  const leaves = (value: unknown, path = ""): string[] =>
    (value !== null && typeof value === "object"
      ? Object.entries(value).flatMap(([key, child]) => leaves(child, Array.isArray(value) ? `${path}[]` : `${path}.${key}`))
      : [path]);

  const createPortfolio = async (escala: number) => {
    await createHolding({
      ticker: "GGAL", escala, movimientos: [{ fecha: "2026-12-15", tipo: "aporte", monto: 1_250_000 * escala, cantidad: 10_000 * escala }],
    });
    await createManual("Fondo para la casa", "bonos", 9_876_543 * escala);
  };

  it("solo tiene los campos permitidos", async () => {
    await createPortfolio(1);
    expect([...new Set(leaves(await load()))].sort()).toEqual([
      ".activos[].clase", ".activos[].desdeLaCompra.ars", ".activos[].desdeLaCompra.usd", ".activos[].fuente",
      ".activos[].moneda", ".activos[].precio.esCierre", ".activos[].precio.fecha", ".activos[].precio.hora",
      ".activos[].precio.viejo", ".activos[].ticker", ".activos[].variacion.dia", ".activos[].variacion.mes",
      ".activos[].variacion.semana", ".control", ".dia", ".generado", ".rueda", ".sinTicker[]", ".tipo",
    ]);
  });

  it("no cambia aunque los montos y las cantidades sean mil veces mayores", async () => {
    await createPortfolio(1);
    const chico = await load();
    await ManualAssetModel.deleteMany({ userId: USER_ID });
    await createPortfolio(1000);
    expect(await load()).toEqual(chico);
  });

  it("no lleva nombres, montos, cantidades ni la fecha de compra", async () => {
    await createPortfolio(1);
    const content = JSON.stringify(await load());
    ["Ahorro", "Fondo", "7654321", "7654300", "76543", "1250000", "9876543", "2026-12-01", "2026-12-15"]
      .forEach((secret) => expect(content).not.toContain(secret));
  });

  it("el formato rechaza cualquier campo de más", async () => {
    await createPortfolio(1);
    const summary = await load();
    const [asset] = summary.activos;
    expect(investmentSummarySchema.safeParse(summary).success).toBe(true);
    expect(investmentSummarySchema.safeParse({ ...summary, total: 1 }).success).toBe(false);
    expect(investmentSummarySchema.safeParse({ ...summary, activos: [{ ...asset, cantidad: 1 }] }).success).toBe(false);
    expect(investmentSummarySchema.safeParse({ ...summary, sinTicker: ["Fondo para la casa"] }).success).toBe(false);
  });
});
