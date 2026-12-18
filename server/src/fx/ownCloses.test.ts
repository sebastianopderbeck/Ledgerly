import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn(),
}));
import { withDb } from "../testing/withDb.js";
import { InstrumentCloseModel } from "../db/models.js";
import { fetchInstrumentHistory, PriceSourceError } from "./instrumentPrices.js";
import { closesFor, readOwnCloses, saveOwnClose } from "./ownCloses.js";

withDb();

const AT = new Date("2026-12-17T15:00:00Z");

beforeEach(() => {
  vi.mocked(fetchInstrumentHistory).mockReset();
});

describe("cierres propios", () => {
  it("saveOwnClose pisa la misma fecha", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 105 });
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 98 });
    expect(await readOwnCloses("cedears", "TSM")).toEqual([
      { fecha: "2026-12-16", cierre: 98 }, { fecha: "2026-12-17", cierre: 105 },
    ]);
    expect(await InstrumentCloseModel.countDocuments()).toBe(2);
  });

  it("readOwnCloses solo trae esa fuente y ese ticker", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
    await saveOwnClose("cedears", "NU", { fecha: "2026-12-17", cierre: 50 });
    await saveOwnClose("acciones", "TSM", { fecha: "2026-12-17", cierre: 70 });
    expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 100 }]);
  });
});

describe("closesFor", () => {
  it("sin historial guarda el precio en vivo con la fecha de la captura", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    const closes = await closesFor({
      fuente: "cedears", ticker: "TSM", desde: "2026-12-17", at: AT, persist: true, livePrice: async () => 150,
    });
    expect(closes).toEqual([{ fecha: "2026-12-17", cierre: 150 }]);
    expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 150 }]);
  });

  it("sin persistir suma el precio en vivo a lo guardado pero no escribe", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 });
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 145 });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    const closes = await closesFor({
      fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: false, livePrice: async () => 150,
    });
    expect(closes).toEqual([{ fecha: "2026-12-16", cierre: 140 }, { fecha: "2026-12-17", cierre: 150 }]);
    expect(await readOwnCloses("cedears", "TSM")).toEqual([
      { fecha: "2026-12-16", cierre: 140 }, { fecha: "2026-12-17", cierre: 145 },
    ]);
  });

  it("con historial de data912 no pide el precio en vivo ni escribe", async () => {
    const livePrice = vi.fn(async () => 150);
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([{ fecha: "2026-12-16", cierre: 120 }]);
    expect(await closesFor({ fuente: "cedears", ticker: "AAPL", desde: "2026-12-16", at: AT, persist: true, livePrice }))
      .toEqual([{ fecha: "2026-12-16", cierre: 120 }]);
    expect(livePrice).not.toHaveBeenCalled();
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("un ticker que falta en la lista en vivo o viene en cero no captura", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    for (const price of [null, 0]) {
      expect(await closesFor({
        fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true, livePrice: async () => price,
      })).toEqual([{ fecha: "2026-12-16", cierre: 140 }]);
    }
    expect(await InstrumentCloseModel.countDocuments()).toBe(1);
  });

  it("sin historial y sin cierres que cubran el desde devuelve vacío y no escribe", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    expect(await closesFor({
      fuente: "acciones", ticker: "GGAL", desde: "2026-09-01", at: AT, persist: true, livePrice: async () => 150,
    })).toEqual([]);
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("cripto sin historial no pide el precio en vivo ni toca la base", async () => {
    const livePrice = vi.fn(async () => 150);
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    expect(await closesFor({ fuente: "cripto", ticker: "XYZ", desde: "2026-12-16", at: AT, persist: true, livePrice }))
      .toEqual([]);
    expect(livePrice).not.toHaveBeenCalled();
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("los errores del historial y del precio en vivo se propagan", async () => {
    vi.mocked(fetchInstrumentHistory).mockRejectedValueOnce(new PriceSourceError("caída"));
    await expect(closesFor({
      fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true, livePrice: async () => 150,
    })).rejects.toBeInstanceOf(PriceSourceError);
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    await expect(closesFor({
      fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true,
      livePrice: async () => { throw new PriceSourceError("caída"); },
    })).rejects.toBeInstanceOf(PriceSourceError);
  });
});
