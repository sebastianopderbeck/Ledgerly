import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
vi.mock("../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
vi.mock("../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../fx/instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn(),
  fetchLivePrices: vi.fn(),
}));
import { Types } from "mongoose";
import { withDb } from "../testing/withDb.js";
import { InstrumentCloseModel, ManualAssetModel } from "../db/models.js";
import { toManualAssetDTO } from "../http/mappers.js";
import { fetchInstrumentHistory, fetchLivePrices, PriceSourceError } from "../fx/instrumentPrices.js";
import { readOwnCloses, saveOwnClose } from "../fx/ownCloses.js";
import { createRegenerationContext, refreshInstrumentAssets, regenerateInstrumentAsset } from "./refreshInstruments.js";

withDb();

const HOY = "2026-10-03";
const USER_ID = new Types.ObjectId();
const OTHER_USER_ID = new Types.ObjectId();

const instrumento = (ticker: string, pendiente = false) => ({
  ticker, fuente: "acciones", cantidadInicial: 10, desde: "2026-09-01", ultimoPrecio: null, pendiente,
});

const createAsset = (ticker: string, extra: object = {}, userId = USER_ID) =>
  ManualAssetModel.create({
    userId, nombre: ticker, tipo: "inversion", moneda: "ARS", clase: "acciones",
    valuaciones: [{ fecha: "2026-09-01", monto: 1 }], instrumento: instrumento(ticker), ...extra,
  });

const createTsm = (desde: string, userId = USER_ID) =>
  ManualAssetModel.create({
    userId, nombre: "TSM", tipo: "inversion", moneda: "ARS", clase: "acciones", valuaciones: [],
    instrumento: { ticker: "TSM", fuente: "cedears", cantidadInicial: 10, desde, ultimoPrecio: null, pendiente: false },
  });

const savedValuations = async (id: Types.ObjectId, userId = USER_ID) =>
  (await ManualAssetModel.findOne({ _id: id, userId }))?.valuaciones.map(({ fecha, monto }) => ({ fecha, monto }));

const history = [{ fecha: "2026-09-01", cierre: 100 }, { fecha: "2026-09-29", cierre: 100 }, { fecha: "2026-10-02", cierre: 120 }];

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.mocked(fetchInstrumentHistory).mockReset();
  vi.mocked(fetchLivePrices).mockReset();
});

describe("modelo", () => {
  it("un doc viejo sin instrumento ni cantidad se mapea con null", async () => {
    const { insertedId } = await ManualAssetModel.collection.insertOne({
      userId: USER_ID, nombre: "Viejo", tipo: "inversion", moneda: "USD", clase: "cripto",
      valuaciones: [{ fecha: "2026-09-01", monto: 5 }],
      movimientos: [{ _id: new Types.ObjectId(), fecha: "2026-09-02", tipo: "aporte", monto: 3 }],
    });
    const doc = await ManualAssetModel.findOne({ _id: insertedId, userId: USER_ID });
    const dto = toManualAssetDTO(doc!);
    expect(dto.instrumento).toBeNull();
    expect(dto.movimientos[0]?.cantidad).toBeNull();
  });
});

describe("regenerateInstrumentAsset", () => {
  it("regenera las valuaciones y limpia pendiente", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);
    const doc = await createAsset("GGAL", { instrumento: instrumento("GGAL", true) });
    const context = await createRegenerationContext({ hoy: HOY, live: false });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(true);

    const saved = await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID });
    expect(saved?.valuaciones.map(({ fecha, monto }) => ({ fecha, monto }))).toEqual([
      { fecha: "2026-09-01", monto: 1000 },
      { fecha: "2026-09-30", monto: 1000 },
      { fecha: "2026-10-03", monto: 1200 },
    ]);
    expect(toManualAssetDTO(saved!).instrumento?.ultimoPrecio).toEqual({ fecha: "2026-10-02", precio: 120 });
    expect(saved?.instrumento?.pendiente).toBe(false);
  });

  it("si la fuente cae marca pendiente solo cuando se pide", async () => {
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new PriceSourceError("caída"));
    const doc = await createAsset("GGAL");
    const context = await createRegenerationContext({ hoy: HOY, live: false });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: false })).toBe(false);
    expect((await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID }))?.instrumento?.pendiente).toBe(false);

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(false);
    const saved = await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID });
    expect(saved?.instrumento?.pendiente).toBe(true);
    expect(saved?.valuaciones.map(({ fecha, monto }) => ({ fecha, monto }))).toEqual([{ fecha: "2026-09-01", monto: 1 }]);
  });

  it("con live usa el precio en vivo para hoy", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["GGAL", 150]]));
    const doc = await createAsset("GGAL");
    const context = await createRegenerationContext({ hoy: HOY, live: true });

    await regenerateInstrumentAsset(doc, context, { markPending: false });

    const saved = await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID });
    expect(toManualAssetDTO(saved!).instrumento?.ultimoPrecio).toEqual({ fecha: HOY, precio: 150 });
  });
});

describe("regenerateInstrumentAsset con cierres propios", () => {
  it("un ticker sin historial guarda el precio en vivo y se valúa con él, también sin live", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    const doc = await createTsm("2026-12-17");
    const context = await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(true);

    const saved = await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID });
    expect(await savedValuations(doc._id)).toEqual([{ fecha: "2026-12-17", monto: 1500 }]);
    expect(toManualAssetDTO(saved!).instrumento?.ultimoPrecio).toEqual({ fecha: "2026-12-17", precio: 150 });
    expect(saved?.instrumento?.pendiente).toBe(false);
    expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 150 }]);
  });

  it("una segunda captura de la misma fecha pisa la primera", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    const doc = await createTsm("2026-12-17");
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    await regenerateInstrumentAsset(
      doc, await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") }), { markPending: true },
    );
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 155]]));
    await regenerateInstrumentAsset(
      doc, await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T20:00:00Z") }), { markPending: true },
    );

    expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 155 }]);
    expect(await savedValuations(doc._id)).toEqual([{ fecha: "2026-12-17", monto: 1550 }]);
  });

  it("con la lista en vivo caída valúa con los cierres ya guardados", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockRejectedValue(new PriceSourceError("caída"));
    const doc = await createTsm("2026-12-16");
    const context = await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T10:00:00Z") });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(true);
    expect(await savedValuations(doc._id)).toEqual([
      { fecha: "2026-12-16", monto: 1400 }, { fecha: "2026-12-17", monto: 1400 },
    ]);
  });

  it("un activo con historia cuyo historial de data912 viene vacío no pierde valuaciones anteriores", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["GGAL", 150]]));
    const doc = await createAsset("GGAL");
    const context = await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T10:00:00Z") });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(false);
    expect(await savedValuations(doc._id)).toEqual([{ fecha: "2026-09-01", monto: 1 }]);
    expect((await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID }))?.instrumento?.pendiente).toBe(true);
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("sin historial ni precio en vivo queda pendiente si se pide", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map());
    const doc = await createTsm("2026-12-17");
    const context = await createRegenerationContext({ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(false);
    expect((await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID }))?.instrumento?.pendiente).toBe(true);
  });

  it("un ticker con historial no escribe cierres propios", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["GGAL", 150]]));
    const doc = await createAsset("GGAL");
    const context = await createRegenerationContext({ hoy: HOY, live: false, now: new Date("2026-10-03T15:00:00Z") });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(true);
    expect(fetchLivePrices).not.toHaveBeenCalled();
    expect(await InstrumentCloseModel.countDocuments()).toBe(0);
  });

  it("dos activos con el mismo ticker sin historial: una consulta en vivo y una fila", async () => {
    vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
    vi.mocked(fetchLivePrices).mockResolvedValue(new Map([["TSM", 150]]));
    await createTsm("2026-12-17");
    await createTsm("2026-12-17", OTHER_USER_ID);

    expect(await refreshInstrumentAssets({}, { hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") }))
      .toEqual({ updated: 2, failed: 0 });
    expect(fetchLivePrices).toHaveBeenCalledTimes(1);
    expect(await InstrumentCloseModel.countDocuments()).toBe(1);
  });
});

describe("regenerateInstrumentAsset con errores inesperados", () => {
  it("un Error común marca pendiente y devuelve false", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new TypeError("forma inesperada"));
    const doc = await createAsset("GGAL");
    const context = await createRegenerationContext({ hoy: HOY, live: false });

    expect(await regenerateInstrumentAsset(doc, context, { markPending: true })).toBe(false);
    expect((await ManualAssetModel.findOne({ _id: doc._id, userId: USER_ID }))?.instrumento?.pendiente).toBe(true);
  });
});

describe("refreshInstrumentAssets", () => {
  const seed = async () => {
    await createAsset("GGAL");
    await createAsset("GGAL");
    await createAsset("AL30");
    await ManualAssetModel.create({
      userId: USER_ID, nombre: "Manual", tipo: "inversion", moneda: "ARS", clase: "acciones",
      valuaciones: [{ fecha: "2026-09-01", monto: 7 }],
    });
    vi.mocked(fetchInstrumentHistory).mockImplementation(async (_fuente, ticker) => {
      if (ticker === "AL30") throw new PriceSourceError("caída");
      return history;
    });
  };

  it("cuenta actualizadas y fallidas y baja cada historial una vez", async () => {
    await seed();

    expect(await refreshInstrumentAssets({}, { hoy: HOY, live: false })).toEqual({ updated: 2, failed: 1 });

    const tickers = vi.mocked(fetchInstrumentHistory).mock.calls.map(([, ticker]) => ticker);
    expect(tickers.filter((ticker) => ticker === "GGAL")).toHaveLength(1);
    const manual = await ManualAssetModel.findOne({ userId: USER_ID, nombre: "Manual" });
    expect(manual?.valuaciones.map(({ monto }) => monto)).toEqual([7]);
  });

  it("sigue con el resto cuando un activo lanza un error inesperado", async () => {
    await createAsset("AL30");
    await createAsset("GGAL");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchInstrumentHistory).mockImplementation(async (_fuente, ticker) => {
      if (ticker === "AL30") throw new TypeError("forma inesperada");
      return history;
    });

    expect(await refreshInstrumentAssets({}, { hoy: HOY, live: false })).toEqual({ updated: 1, failed: 1 });
  });

  it("cuenta como fallido un activo cuyo guardado lanza", async () => {
    await createAsset("GGAL");
    await createAsset("GGAL");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);
    const save = vi.spyOn(ManualAssetModel.prototype, "save");
    save.mockRejectedValue(new Error("version"));

    expect(await refreshInstrumentAssets({}, { hoy: HOY, live: false })).toEqual({ updated: 0, failed: 2 });
    expect(save).toHaveBeenCalledTimes(4);
  });

  it("baja una vez el historial de BYMA aunque cambie el desde", async () => {
    await createAsset("GGAL");
    await createAsset("GGAL", { instrumento: { ...instrumento("GGAL"), desde: "2026-09-10" } });
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);

    await refreshInstrumentAssets({}, { hoy: HOY, live: false });

    expect(vi.mocked(fetchInstrumentHistory)).toHaveBeenCalledTimes(1);
  });

  it("con userId solo entran los activos de ese usuario", async () => {
    await createAsset("GGAL");
    await createAsset("GGAL", {}, OTHER_USER_ID);
    vi.mocked(fetchInstrumentHistory).mockResolvedValue(history);

    expect(await refreshInstrumentAssets({ userId: OTHER_USER_ID }, { hoy: HOY, live: false })).toEqual({ updated: 1, failed: 0 });
  });
});
