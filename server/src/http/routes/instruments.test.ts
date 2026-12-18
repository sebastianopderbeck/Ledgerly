import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
vi.mock("../../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
const { fetchInstrumentOptions } = vi.hoisted(() => ({ fetchInstrumentOptions: vi.fn() }));
vi.mock("../../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../fx/instrumentPrices.js")>()),
  createInstrumentOptionsCache: () => fetchInstrumentOptions,
  fetchInstrumentHistory: vi.fn(),
  fetchLivePrices: vi.fn(),
}));
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { createApp } from "../app.js";
import { InstrumentCloseModel, MacroSeriesModel } from "../../db/models.js";
import { fetchInstrumentHistory, fetchLivePrices, PriceSourceError } from "../../fx/instrumentPrices.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
  fetchInstrumentOptions.mockReset();
  vi.mocked(fetchInstrumentHistory).mockReset();
  vi.mocked(fetchLivePrices).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const priceUrl = (query: string) => `/api/net-worth/instruments/bonos/AL30/price?${query}`;
const tsmPriceUrl = (query: string) => `/api/net-worth/instruments/cedears/TSM/price?${query}`;

describe("GET /api/net-worth/instruments", () => {
  it("lista los instrumentos de la clase", async () => {
    fetchInstrumentOptions.mockResolvedValue([{ ticker: "GGAL", fuente: "acciones" }]);
    const res = await auth.api.get("/api/net-worth/instruments?clase=acciones");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ ticker: "GGAL", fuente: "acciones" }]);
    expect((await auth.api.get("/api/net-worth/instruments?clase=otra")).status).toBe(400);
  });

  it("la fuente caída responde 503", async () => {
    fetchInstrumentOptions.mockRejectedValue(new PriceSourceError("caída"));
    const res = await auth.api.get("/api/net-worth/instruments?clase=cripto");
    expect(res.status).toBe(503);
    expect(res.body.error).toBe("No se pudo consultar la fuente de precios");
  });
});

describe("GET /api/net-worth/instruments/:fuente/:ticker/price", () => {
  it("devuelve el cierre de la fecha en la moneda pedida", async () => {
    await MacroSeriesModel.create({ serie: "usd_mep", fecha: "2026-12-02", valor: 1500 });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([{ fecha: "2026-12-01", cierre: 75000 }]);
    const res = await auth.api.get(priceUrl("fecha=2026-12-02&moneda=USD"));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ fecha: "2026-12-01", precio: 50, unidad: 100 });
    expect(fetchInstrumentHistory).toHaveBeenCalledWith("bonos", "AL30", "2026-12-02");
  });

  it("devuelve el precio nativo sin tocar el MEP", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([{ fecha: "2026-12-02", cierre: 75000 }]);
    const res = await auth.api.get(priceUrl("fecha=2026-12-02&moneda=ARS"));
    expect(res.body).toEqual({ fecha: "2026-12-02", precio: 75000, unidad: 100 });
  });

  it("un ticker sin historial ni precio en vivo responde 404", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map());
    const res = await auth.api.get(priceUrl("fecha=2026-12-02&moneda=ARS"));
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Ese instrumento no tiene precios para esa fecha");
  });

  it("un CEDEAR sin historial usa el precio en vivo y no guarda nada", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    const res = await auth.api.get(tsmPriceUrl("fecha=2026-12-04&moneda=ARS"));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ fecha: "2026-12-03", precio: 150, unidad: 1 });
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("una fecha con cierre propio guardado responde con ese cierre", async () => {
    await InstrumentCloseModel.create({ fuente: "cedears", ticker: "TSM", fecha: "2026-12-01", cierre: 140 });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    const res = await auth.api.get(tsmPriceUrl("fecha=2026-12-01&moneda=ARS"));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ fecha: "2026-12-01", precio: 140, unidad: 1 });
  });

  it("una fecha anterior a la primera captura responde 404", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    const res = await auth.api.get(tsmPriceUrl("fecha=2026-11-20&moneda=ARS"));
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Ese instrumento no tiene precios para esa fecha");
  });

  it("la lista en vivo caída responde 503", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockRejectedValue(new PriceSourceError("caída"));
    const res = await auth.api.get(tsmPriceUrl("fecha=2026-12-04&moneda=ARS"));
    expect(res.status).toBe(503);
    expect(res.body.error).toBe("No se pudo consultar la fuente de precios");
  });

  it("la fuente caída responde 503", async () => {
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new PriceSourceError("caída"));
    const res = await auth.api.get(priceUrl("fecha=2026-12-02&moneda=ARS"));
    expect(res.status).toBe(503);
    expect(res.body.error).toBe("No se pudo consultar la fuente de precios");
  });

  it("una fecha futura, una moneda o un ticker inválidos responden 400", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([{ fecha: "2026-12-02", cierre: 75000 }]);
    for (const url of [
      priceUrl("fecha=2027-01-01&moneda=ARS"),
      priceUrl("fecha=2026-12-02&moneda=EUR"),
      "/api/net-worth/instruments/bonos/AL%2F30/price?fecha=2026-12-02&moneda=ARS",
      "/api/net-worth/instruments/otra/AL30/price?fecha=2026-12-02&moneda=ARS",
    ]) {
      const res = await auth.api.get(url);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Consulta de precio inválida");
    }
  });
});
