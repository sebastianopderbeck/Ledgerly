import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
vi.mock("../../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
import { Types } from "mongoose";
import { tradingDtoSchema, tradingFlowsDtoSchema } from "@ledgerly/shared";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { baseScenarioFiles, exportZip } from "../../testing/tradingFixtures.js";
import { createApp } from "../app.js";
import { MacroSeriesModel, TradingEntryModel } from "../../db/models.js";
import { fetchMepRate } from "../../fx/dollarRate.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const importBaseScenario = async () => {
  await auth.api.post("/api/import").attach("file", exportZip(baseScenarioFiles()), "export.zip");
};

beforeEach(() => {
  vi.mocked(fetchMepRate).mockReset();
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/trading", () => {
  it("responde 204 sin movimientos", async () => {
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });

  it("resume el año con el escenario base", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading?desde=2026-01-01&hasta=2026-12-31");
    expect(res.status).toBe(200);
    const dto = tradingDtoSchema.parse(res.body);
    expect(dto.resultado).toBe(-65);
    expect(dto.componentes.copy).toBe(200);
  });

  it("arranca en la primera fila USDT en hora de Argentina sin desde", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(200);
    expect(res.body.desde).toBe("2026-02-28");
  });

  it("recorta hasta a hoy en Argentina", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading?hasta=2027-12-31");
    expect(res.body.hasta).toBe("2026-12-15");
  });

  it("rechaza una fecha inválida", async () => {
    const res = await auth.api.get("/api/trading?desde=2026-13-01");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Período inválido");
  });

  it("responde 204 si solo hay otros activos", async () => {
    await importBaseScenario();
    await TradingEntryModel.deleteMany({ userId: auth.userId, activo: "USDT" });
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });

  it("no mezcla movimientos de otro usuario", async () => {
    await importBaseScenario();
    await TradingEntryModel.collection.updateMany({}, { $set: { userId: new Types.ObjectId() } });
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });
});

describe("GET /api/trading/flows", () => {
  const NO_MEP = "No hay cotización del dólar MEP. Actualizá los datos con el botón de la barra superior.";
  const MEP_POINTS = [
    { serie: "usd_mep", fecha: "2026-02-27", valor: 1000 },
    { serie: "usd_mep", fecha: "2026-04-29", valor: 1100 },
    { serie: "usd_mep", fecha: "2026-06-01", valor: 1200 },
    { serie: "usd_mep", fecha: "2026-06-10", valor: 1300 },
  ];

  it("sin movimientos no devuelve meses", async () => {
    const res = await auth.api.get("/api/trading/flows");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ porMes: [] });
  });

  it("da el neto de cada mes en pesos al MEP del día del depósito o retiro", async () => {
    await importBaseScenario();
    await MacroSeriesModel.insertMany(MEP_POINTS);
    const res = await auth.api.get("/api/trading/flows");
    expect(res.status).toBe(200);
    expect(tradingFlowsDtoSchema.parse(res.body).porMes).toEqual([
      { mes: "2026-02", ars: 1_000_000 },
      { mes: "2026-04", ars: -1_320_000 },
      { mes: "2026-06", ars: 294_500 },
    ]);
    expect(fetchMepRate).not.toHaveBeenCalled();
  });

  it("sin cotización del MEP responde 503", async () => {
    await importBaseScenario();
    vi.mocked(fetchMepRate).mockResolvedValue(null);
    const res = await auth.api.get("/api/trading/flows");
    expect(res.status).toBe(503);
    expect(res.body.error).toBe(NO_MEP);
  });

  it("no mezcla movimientos de otro usuario", async () => {
    await importBaseScenario();
    await TradingEntryModel.collection.updateMany({}, { $set: { userId: new Types.ObjectId() } });
    const res = await auth.api.get("/api/trading/flows");
    expect(res.body).toEqual({ porMes: [] });
  });
});
