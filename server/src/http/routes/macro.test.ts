import { describe, it, expect, vi, beforeEach } from "vitest";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";

vi.mock("../../fx/macroSources.js", () => ({
  MACRO_START: "2025-01-01",
  fetchOficialSeries: vi.fn(),
  fetchMepSeries: vi.fn(),
  fetchUvaSeries: vi.fn(),
  fetchTasa30Series: vi.fn(),
  fetchRem12mSeries: vi.fn(),
}));
vi.mock("../../fx/inflationRate.js", () => ({ fetchInflationSeries: vi.fn() }));
vi.mock("../../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn() }));
vi.mock("../../import/refreshInstruments.js", () => ({ refreshInstrumentAssets: vi.fn() }));

import { fetchMepSeries, fetchOficialSeries, fetchRem12mSeries, fetchTasa30Series, fetchUvaSeries } from "../../fx/macroSources.js";
import { fetchInflationSeries } from "../../fx/inflationRate.js";
import { fetchOficialRate } from "../../fx/dollarRate.js";
import { InflationRateModel, MacroSeriesModel, MortgageCouponModel } from "../../db/models.js";
import { refreshInstrumentAssets } from "../../import/refreshInstruments.js";
import { createApp } from "../app.js";
import { ownedBy } from "../../testing/ownedBy.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const mockedUsd = vi.mocked(fetchOficialSeries);
const mockedUva = vi.mocked(fetchUvaSeries);
const mockedMep = vi.mocked(fetchMepSeries);
const mockedTasa = vi.mocked(fetchTasa30Series);
const mockedRem = vi.mocked(fetchRem12mSeries);
const mockedInflacion = vi.mocked(fetchInflationSeries);
const mockedRate = vi.mocked(fetchOficialRate);

describe("GET /api/macro/series", () => {
  it("devuelve la serie mensual y el spot", async () => {
    await MacroSeriesModel.create([
      { serie: "usd_oficial", fecha: "2025-01-31", valor: 1050 },
      { serie: "uva", fecha: "2025-01-31", valor: 1250.3 },
      { serie: "tasa30", fecha: "2025-01-31", valor: 29.1 },
    ]);
    await InflationRateModel.create({ periodo: "2025-01", variacionMensual: 2.2 });

    const res = await auth.api.get("/api/macro/series");
    expect(res.status).toBe(200);
    expect(res.body.desde).toBe("2025-01");
    expect(res.body.meses).toEqual([
      { periodo: "2025-01", usdOficial: 1050, uva: 1250.3, tasa30: 29.1, inflacion: 2.2 },
    ]);
    expect(res.body.hoy.usdOficial).toBe(1050);
  });

  it("sin series cargadas devuelve meses vacío", async () => {
    const res = await auth.api.get("/api/macro/series");
    expect(res.status).toBe(200);
    expect(res.body.meses).toEqual([]);
  });
});

describe("POST /api/macro/refresh", () => {
  const cuponBase = {
    prestamoNro: "0405727408", fechaDebito: new Date("2025-08-18"), capital: 1, intereses: 1,
    seguroIncendio: 1, totalDebitado: 1000, cuotaPuraUva: 1, cotizacionUva: 1, tea: 9.27, tna: 8.9, cft: 0,
    sourceFileName: "x.pdf",
  };

  beforeEach(async () => {
    mockedUsd.mockResolvedValue([{ fecha: "2025-01-02", valor: 1010 }, { fecha: "2025-01-03", valor: 1015 }]);
    mockedUva.mockResolvedValue([{ fecha: "2025-01-02", valor: 1250.3 }]);
    mockedMep.mockResolvedValue([{ fecha: "2025-01-02", valor: 1180 }]);
    mockedTasa.mockResolvedValue([{ fecha: "2025-01-02", valor: 29.1 }]);
    mockedRem.mockResolvedValue([{ fecha: "2025-01-31", valor: 25 }]);
    mockedInflacion.mockResolvedValue([{ periodo: "2025-01", variacionMensual: 2.2 }]);
    mockedRate.mockResolvedValue(1350);
    vi.mocked(refreshInstrumentAssets).mockReset();
    vi.mocked(refreshInstrumentAssets).mockResolvedValue({ updated: 2, failed: 1 });
  });

  it("devuelve el resumen de lo actualizado", async () => {
    await MortgageCouponModel.insertMany(ownedBy(auth.userId, [
      { ...cuponBase, cuotaNro: 1, sourceHash: "c1" },
      { ...cuponBase, cuotaNro: 2, sourceHash: "c2", tipoCambioUsd: 999, tipoCambioSource: "manual" },
    ]));

    const res = await auth.api.post("/api/macro/refresh");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      series: { usdOficial: 2, usdMep: 1, uva: 1, tasa30: 1, rem12m: 1, inflacion: 1 },
      tipoCambio: {
        cupones: { updated: 1, skipped: 0 },
        auto: { updated: 0, skipped: 0 },
        sueldos: { updated: 0, skipped: 0 },
      },
      inversiones: { updated: 2, failed: 1 },
    });
    expect(refreshInstrumentAssets).toHaveBeenCalledWith(
      { userId: expect.anything() },
      { hoy: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), live: true },
    );
    const [filter] = vi.mocked(refreshInstrumentAssets).mock.calls[0];
    expect(String(filter.userId)).toBe(String(auth.userId));
  });

  it("persiste las series y el tipo de cambio traídos", async () => {
    await MortgageCouponModel.create({ userId: auth.userId, ...cuponBase, cuotaNro: 1, sourceHash: "c1" });

    await auth.api.post("/api/macro/refresh");

    expect(await MacroSeriesModel.countDocuments()).toBe(6);
    expect(await InflationRateModel.countDocuments()).toBe(1);
    const cupon = await MortgageCouponModel.findOne({ userId: auth.userId, cuotaNro: 1 });
    expect(cupon?.tipoCambioUsd).toBe(1350);
    expect(cupon?.tipoCambioSource).toBe("api");
  });

  it("es idempotente: dos llamadas seguidas no duplican puntos de serie", async () => {
    await auth.api.post("/api/macro/refresh");
    await auth.api.post("/api/macro/refresh");

    expect(await MacroSeriesModel.countDocuments()).toBe(6);
  });
});
