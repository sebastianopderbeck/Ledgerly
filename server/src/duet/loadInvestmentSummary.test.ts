import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
vi.mock("../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../fx/instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn(),
  fetchBymaQuotes: vi.fn().mockRejectedValue(new Error("sin red")),
}));
vi.mock("./marketCalendar.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./marketCalendar.js")>()),
  fetchMarketHolidays: vi.fn().mockResolvedValue(null),
}));
import { Types } from "mongoose";
import { withDb } from "../testing/withDb.js";
import { InstrumentCloseModel, MacroSeriesModel, ManualAssetModel } from "../db/models.js";
import { fetchInstrumentHistory } from "../fx/instrumentPrices.js";
import { loadInvestmentSummary } from "./loadInvestmentSummary.js";

withDb();

const AT = new Date("2026-12-22T14:20:00Z");
const USER_ID = new Types.ObjectId();
const OTHER_USER_ID = new Types.ObjectId();

const createHolding = (ticker: string, fuente: string, userId = USER_ID) =>
  ManualAssetModel.create({
    userId, nombre: ticker, tipo: "inversion", moneda: "ARS", clase: "acciones", valuaciones: [],
    movimientos: [{ fecha: "2026-12-01", tipo: "aporte", monto: 1000, cantidad: 10 }],
    instrumento: { ticker, fuente, cantidadInicial: 0, desde: "2026-12-01", ultimoPrecio: null, pendiente: false },
  });

beforeEach(async () => {
  vi.mocked(fetchInstrumentHistory).mockReset()
    .mockResolvedValue([{ fecha: "2026-12-01", cierre: 100 }, { fecha: "2026-12-18", cierre: 100 }, { fecha: "2026-12-21", cierre: 110 }]);
  await MacroSeriesModel.create([
    { serie: "usd_mep", fecha: "2026-12-01", valor: 1000 }, { serie: "usd_mep", fecha: "2026-12-21", valor: 1100 },
  ]);
});

describe("loadInvestmentSummary", () => {
  it("lee los activos de su dueño y no los de otro usuario", async () => {
    await createHolding("GGAL", "acciones");
    await createHolding("YPFD", "acciones", OTHER_USER_ID);
    const { activos } = await loadInvestmentSummary(USER_ID, AT);
    expect(activos).toMatchObject([{ ticker: "GGAL", variacion: { dia: 10 }, desdeLaCompra: { ars: 10, usd: 0 } }]);
  });

  it("usa los cierres propios de un CEDEAR sin historial y no guarda nada", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    await createHolding("TSM", "cedears");
    await InstrumentCloseModel.create([
      { fuente: "cedears", ticker: "TSM", fecha: "2026-12-01", cierre: 100 },
      { fuente: "cedears", ticker: "TSM", fecha: "2026-12-18", cierre: 96 },
      { fuente: "cedears", ticker: "TSM", fecha: "2026-12-21", cierre: 120 },
    ]);
    expect((await loadInvestmentSummary(USER_ID, AT)).activos[0].variacion.dia).toBe(25);
    expect(await InstrumentCloseModel.countDocuments()).toBe(3);
  });
});
