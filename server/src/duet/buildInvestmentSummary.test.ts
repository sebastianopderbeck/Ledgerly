import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
vi.mock("../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../fx/instrumentPrices.js")>()),
  fetchBymaQuotes: vi.fn(),
  fetchCryptoChange24h: vi.fn(),
}));
vi.mock("../fx/ownCloses.js", () => ({ closesFor: vi.fn() }));
vi.mock("./marketCalendar.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./marketCalendar.js")>()),
  fetchMarketHolidays: vi.fn(),
}));
import { investmentSummarySchema, type InvestmentClass, type InvestmentSummary, type ManualAssetDTO } from "@ledgerly/shared";
import { fetchBymaQuotes, fetchCryptoChange24h, PriceSourceError } from "../fx/instrumentPrices.js";
import { closesFor } from "../fx/ownCloses.js";
import { buildInvestmentSummary, controlOf, summaryFileName } from "./loadInvestmentSummary.js";
import { fetchMarketHolidays } from "./marketCalendar.js";

const AT = new Date("2026-12-22T14:20:00Z");
const MEP = [{ fecha: "2026-12-01", valor: 1000 }, { fecha: "2026-12-15", valor: 1050 }, { fecha: "2026-12-21", valor: 1100 }];

const CIERRES = [
  { fecha: "2026-11-20", cierre: 80 }, { fecha: "2026-12-01", cierre: 100 },
  { fecha: "2026-12-14", cierre: 125 }, { fecha: "2026-12-18", cierre: 100 }, { fecha: "2026-12-21", cierre: 110 },
];

const quotes = (prices: Record<string, number>) => ({
  tomado: AT,
  cotizaciones: new Map(Object.entries(prices).map(([ticker, precio]) => [ticker, { precio, operado: true }])),
});

type Movement = ManualAssetDTO["movimientos"][number];

interface HoldingInput {
  ticker: string;
  escala?: number;
  movimientos?: Movement[];
  changes?: Partial<ManualAssetDTO>;
  fuente?: "acciones" | "cripto";
}

const movement = (fecha: string, tipo: Movement["tipo"], monto: number, cantidad: number): Movement =>
  ({ id: `${fecha}-${tipo}`, fecha, tipo, monto, cantidad });

const holding = ({ ticker, escala = 1, movimientos = [], changes = {}, fuente = "acciones" }: HoldingInput): ManualAssetDTO => ({
  id: ticker, nombre: `Ahorro privado ${ticker}`, tipo: "inversion", moneda: "ARS", clase: "acciones",
  valuaciones: [{ fecha: "2026-12-01", monto: 7_654_321 * escala }],
  movimientos: [movement("2026-12-01", "aporte", 7_654_300 * escala, 76_543 * escala), ...movimientos],
  instrumento: { ticker, fuente, cantidadInicial: 0, desde: "2026-12-01", ultimoPrecio: null, pendiente: false },
  ...changes,
});

const bitcoin = () => holding({ ticker: "BTC", fuente: "cripto", changes: { clase: "cripto", moneda: "USD" } });

const manual = (nombre: string, clase: InvestmentClass | null, monto: number): ManualAssetDTO => ({
  id: nombre, nombre, tipo: "inversion", moneda: "ARS", clase, valuaciones: [{ fecha: "2026-12-01", monto }], movimientos: [], instrumento: null,
});

const build = (...assets: ManualAssetDTO[]): Promise<InvestmentSummary> => buildInvestmentSummary({ assets, mepPoints: MEP, at: AT });

beforeEach(() => {
  vi.mocked(closesFor).mockReset().mockResolvedValue(CIERRES);
  vi.mocked(fetchBymaQuotes).mockReset().mockResolvedValue(quotes({ GGAL: 121, YPFD: 90 }));
  vi.mocked(fetchCryptoChange24h).mockReset().mockResolvedValue(0.02);
  vi.mocked(fetchMarketHolidays).mockReset().mockResolvedValue(new Set(["2026-12-25"]));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildInvestmentSummary", () => {
  it("arma el resumen de los activos que tiene hoy", async () => {
    const summary = await build(holding({ ticker: "GGAL" }));
    expect(summary).toMatchObject({ tipo: "inversiones", dia: "2026-12-22", generado: "2026-12-22T11:20:00-03:00" });
    expect(summary.rueda).toEqual({ hoy: "si", ultima: "2026-12-21" });
    expect(summary.activos).toEqual([{
      ticker: "GGAL", clase: "acciones", fuente: "acciones", moneda: "ARS",
      precio: { fecha: "2026-12-21", hora: null, viejo: false },
      variacion: { dia: 10, semana: -12, mes: 37.5 },
      hoyVa: { porcentaje: 10, hora: "11:20" },
      desdeLaCompra: { ars: 10, usd: 0 },
    }]);
    expect(summary.control).toBe(controlOf(summary.activos));
    expect(summaryFileName(summary.dia)).toBe("inversiones-2026-12-22.json");
  });

  it("se actualiza solo: un activo vendido entero deja de aparecer", async () => {
    const vendido = holding({ ticker: "GGAL", movimientos: [movement("2026-12-15", "retiro", 5, 76_543)] });
    const enParte = holding({ ticker: "YPFD", movimientos: [movement("2026-12-15", "retiro", 5, 10)] });
    expect((await build(vendido, enParte)).activos.map(({ ticker }) => ticker)).toEqual(["YPFD"]);
  });

  it("junta en uno los activos con el mismo ticker", async () => {
    const summary = await build(holding({ ticker: "GGAL" }), holding({ ticker: "GGAL", escala: 2 }));
    expect(summary.activos.map(({ ticker }) => ticker)).toEqual(["GGAL"]);
  });

  it("de un activo sin ticker solo sale la clase", async () => {
    const summary = await build(
      manual("Fondo para la casa", "bonos", 500), manual("Otro fondo", "bonos", 500), manual("Sin clase", null, 500),
      manual("Ya cerrado", "cripto", 0),
    );
    expect(summary.sinTicker).toEqual(["bonos", "otra"]);
    expect(summary.activos).toEqual([]);
  });

  it("de la cripto cuenta las últimas 24 horas", async () => {
    vi.mocked(closesFor).mockResolvedValue([...CIERRES, { fecha: "2026-12-22", cierre: 120 }]);
    expect((await build(bitcoin())).activos[0]).toMatchObject({
      moneda: "USD", precio: { fecha: "2026-12-22", hora: "11:20" }, variacion: { dia: 2 }, hoyVa: null, desdeLaCompra: { usd: 20 },
    });
  });

  it("si una fuente falla, ese ticker queda sin precio y el resto sale igual", async () => {
    vi.mocked(closesFor).mockImplementation(async ({ fuente }) => {
      if (fuente === "cripto") throw new PriceSourceError("Binance no responde");
      return CIERRES;
    });
    vi.mocked(fetchBymaQuotes).mockRejectedValue(new PriceSourceError("data912 no responde"));
    const summary = await build(holding({ ticker: "GGAL" }), bitcoin());
    expect(summary.activos).toMatchObject([{ ticker: "GGAL", hoyVa: null }]);
    expect(summary.sinPrecio).toEqual(["BTC"]);
  });

  it("pide los cierres sin guardar nada", async () => {
    await build(holding({ ticker: "GGAL" }));
    expect(closesFor).toHaveBeenCalledWith(expect.objectContaining({ ticker: "GGAL", persist: false }));
  });
});

describe("privacidad del archivo", () => {
  const leaves = (value: unknown, path = ""): string[] =>
    (value !== null && typeof value === "object"
      ? Object.entries(value).flatMap(([key, child]) => leaves(child, Array.isArray(value) ? `${path}[]` : `${path}.${key}`))
      : [path]);

  const buildPortfolio = (escala: number) => build(
    holding({ ticker: "GGAL", escala, movimientos: [movement("2026-12-15", "aporte", 1_250_000 * escala, 10_000 * escala)] }),
    manual("Fondo para la casa", "bonos", 9_876_543 * escala),
  );

  it("solo tiene los campos permitidos", async () => {
    expect([...new Set(leaves(await buildPortfolio(1)))].sort()).toEqual([
      ".activos[].clase", ".activos[].desdeLaCompra.ars", ".activos[].desdeLaCompra.usd", ".activos[].fuente",
      ".activos[].hoyVa.hora", ".activos[].hoyVa.porcentaje", ".activos[].moneda", ".activos[].precio.fecha", ".activos[].precio.hora",
      ".activos[].precio.viejo", ".activos[].ticker", ".activos[].variacion.dia", ".activos[].variacion.mes",
      ".activos[].variacion.semana", ".control", ".dia", ".generado", ".rueda.hoy", ".rueda.ultima", ".sinTicker[]", ".tipo",
    ]);
  });

  it("no cambia aunque los montos y las cantidades sean mil veces mayores", async () => {
    expect(await buildPortfolio(1000)).toEqual(await buildPortfolio(1));
  });

  it("no lleva nombres, montos, cantidades ni la fecha de compra", async () => {
    const content = JSON.stringify(await buildPortfolio(1));
    ["Ahorro", "Fondo", "7654321", "7654300", "76543", "1250000", "9876543", "2026-12-01", "2026-12-15"]
      .forEach((secret) => expect(content).not.toContain(secret));
  });

  it("el formato rechaza cualquier campo de más", async () => {
    const summary = await buildPortfolio(1);
    const [asset] = summary.activos;
    expect(investmentSummarySchema.safeParse(summary).success).toBe(true);
    expect(investmentSummarySchema.safeParse({ ...summary, total: 1 }).success).toBe(false);
    expect(investmentSummarySchema.safeParse({ ...summary, activos: [{ ...asset, cantidad: 1 }] }).success).toBe(false);
    expect(investmentSummarySchema.safeParse({ ...summary, sinTicker: ["Fondo para la casa"] }).success).toBe(false);
  });
});
