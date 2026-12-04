import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
vi.mock("../../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
vi.mock("../../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../fx/instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn(),
  fetchLivePrices: vi.fn(),
}));
import type { ManualAssetDTO } from "@ledgerly/shared";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { createApp } from "../app.js";
import { ManualAssetModel } from "../../db/models.js";
import { toManualAssetDTO } from "../mappers.js";
import { fetchInstrumentHistory, PriceSourceError } from "../../fx/instrumentPrices.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const HISTORY = [{ fecha: "2026-10-01", cierre: 100 }, { fecha: "2026-10-02", cierre: 120 }];
const INSTRUMENT_BODY = {
  nombre: "Galicia", tipo: "inversion", moneda: "ARS", clase: "acciones",
  instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 10 },
  valuacion: { fecha: "2026-10-01", monto: 1000 },
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-10-03T12:00:00Z"));
  vi.mocked(fetchInstrumentHistory).mockReset();
  vi.mocked(fetchInstrumentHistory).mockResolvedValue(HISTORY);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const createAsset = (body: object) => auth.api.post("/api/net-worth/assets").send(body);
const patchAsset = (id: string, body: object) => auth.api.patch(`/api/net-worth/assets/${id}`).send(body);
const addMovement = (id: string, body: object) => auth.api.post(`/api/net-worth/assets/${id}/movements`).send(body);
const patchMovement = (id: string, movementId: string, body: object) =>
  auth.api.patch(`/api/net-worth/assets/${id}/movements/${movementId}`).send(body);
const deleteMovement = (id: string, movementId: string) =>
  auth.api.delete(`/api/net-worth/assets/${id}/movements/${movementId}`);

const withContribution = async (): Promise<ManualAssetDTO> =>
  (await createAsset({ ...INSTRUMENT_BODY, aporteInicial: true })).body as ManualAssetDTO;

const stored = async (id: string): Promise<ManualAssetDTO> => {
  const doc = await ManualAssetModel.findOne({ _id: id, userId: auth.userId });
  if (!doc) throw new Error("missing asset");
  return toManualAssetDTO(doc);
};

const contribution = { fecha: "2026-10-02", tipo: "aporte", monto: 100, cantidad: 5 };

describe("alta con instrumento", () => {
  it("el alta con aporte inicial guarda la cantidad y regenera", async () => {
    const res = await createAsset({ ...INSTRUMENT_BODY, aporteInicial: true });
    const body = res.body as ManualAssetDTO;
    expect(res.status).toBe(201);
    expect(body.movimientos[0]?.cantidad).toBe(10);
    expect(body.instrumento?.cantidadInicial).toBe(0);
    expect(body.valuaciones.at(-1)).toEqual({ fecha: "2026-10-03", monto: 1200 });
  });

  it("el alta sin aporte inicial guarda la tenencia inicial", async () => {
    const body = (await createAsset(INSTRUMENT_BODY)).body as ManualAssetDTO;
    expect(body.instrumento?.cantidadInicial).toBe(10);
    expect(body.instrumento?.desde).toBe("2026-10-01");
    expect(body.movimientos).toEqual([]);
  });
});

describe("movimientos con instrumento", () => {
  it("si la fuente cae al guardar un aporte, se guarda y queda pendiente", async () => {
    const asset = await withContribution();
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new PriceSourceError("caída"));
    const res = await addMovement(asset.id, contribution);
    const body = res.body as ManualAssetDTO;
    expect(res.status).toBe(201);
    expect(body.movimientos).toHaveLength(2);
    expect(body.valuaciones).toEqual(asset.valuaciones);
    expect(body.instrumento?.pendiente).toBe(true);
  });

  it("un aporte sin cantidad o con valor se rechaza", async () => {
    const asset = await withContribution();
    const missing = await addMovement(asset.id, { fecha: "2026-10-02", tipo: "aporte", monto: 100 });
    expect(missing.status).toBe(400);
    expect(missing.body.error).toBe("Falta la cantidad");
    const withValue = await addMovement(asset.id, { ...contribution, valor: 500 });
    expect(withValue.status).toBe(400);
    expect(withValue.body.error).toBe("Datos del movimiento inválidos");
  });

  it("una venta mayor a la tenencia se rechaza sin guardar", async () => {
    const asset = await withContribution();
    const res = await addMovement(asset.id, { fecha: "2026-10-02", tipo: "retiro", monto: 100, cantidad: 11 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Vendés más de lo que tenías a esa fecha");
    expect(await stored(asset.id)).toEqual(asset);
  });

  it("corregir o borrar un aporte que deja una venta sin tenencia se rechaza", async () => {
    const asset = await withContribution();
    await addMovement(asset.id, { fecha: "2026-10-02", tipo: "retiro", monto: 100, cantidad: 8 });
    const before = await stored(asset.id);
    const aporte = before.movimientos.find(({ tipo }) => tipo === "aporte");
    if (!aporte) throw new Error("missing contribution");
    const patched = await patchMovement(asset.id, aporte.id, { fecha: aporte.fecha, tipo: "aporte", monto: aporte.monto, cantidad: 5 });
    expect(patched.status).toBe(400);
    expect(patched.body.error).toBe("Vendés más de lo que tenías a esa fecha");
    const deleted = await deleteMovement(asset.id, aporte.id);
    expect(deleted.status).toBe(400);
    expect(deleted.body.error).toBe("Vendés más de lo que tenías a esa fecha");
    expect(await stored(asset.id)).toEqual(before);
  });

  it("un movimiento anterior al alta se rechaza", async () => {
    const asset = await withContribution();
    const res = await addMovement(asset.id, { ...contribution, fecha: "2026-09-30" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("La fecha es anterior al alta de la inversión");
  });

  it("una inversión sin instrumento no acepta cantidad", async () => {
    const manual = (await createAsset({
      nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", valuacion: { fecha: "2026-10-01", monto: 1000 },
    })).body as ManualAssetDTO;
    const res = await addMovement(manual.id, contribution);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Datos del movimiento inválidos");
  });
});

describe("edición del activo con instrumento", () => {
  it("el valor de una inversión con instrumento no se toca a mano", async () => {
    const asset = await withContribution();
    const patched = await patchAsset(asset.id, { valuacion: { fecha: "2026-10-02", monto: 5 } });
    expect(patched.status).toBe(409);
    expect(patched.body.error).toBe("El valor de esta inversión se calcula solo");
    const deleted = await auth.api.delete(`/api/net-worth/assets/${asset.id}/valuations/2026-10-01`);
    expect(deleted.status).toBe(409);
    expect(deleted.body.error).toBe("El valor de esta inversión se calcula solo");
  });

  it("no deja cambiar el tipo ni pasar a una clase incompatible", async () => {
    const asset = await withContribution();
    const tipo = await patchAsset(asset.id, { tipo: "ahorro" });
    expect(tipo.status).toBe(409);
    expect(tipo.body.error).toBe("Tiene un instrumento: no se puede cambiar el tipo");
    const clase = await patchAsset(asset.id, { clase: "bonos" });
    expect(clase.status).toBe(400);
    expect(clase.body.error).toBe("La clase no corresponde al instrumento");
  });

  it("corregir la cantidad inicial regenera", async () => {
    const asset = (await createAsset(INSTRUMENT_BODY)).body as ManualAssetDTO;
    const res = await patchAsset(asset.id, { cantidadInicial: 20 });
    expect(res.status).toBe(200);
    expect((res.body as ManualAssetDTO).valuaciones.at(-1)?.monto).toBe(2400);
  });

  it("una cantidad inicial en una inversión sin instrumento se rechaza", async () => {
    const manual = (await createAsset({
      nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", valuacion: { fecha: "2026-10-01", monto: 1000 },
    })).body as ManualAssetDTO;
    expect((await patchAsset(manual.id, { cantidadInicial: 3 })).status).toBe(400);
  });
});

describe("error inesperado al regenerar", () => {
  it("el alta responde 201 con el activo guardado y pendiente", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new TypeError("forma inesperada"));

    const res = await createAsset(INSTRUMENT_BODY);

    expect(res.status).toBe(201);
    expect((res.body as ManualAssetDTO).instrumento?.pendiente).toBe(true);
    expect((await stored((res.body as ManualAssetDTO).id)).instrumento?.pendiente).toBe(true);
  });

  it("agregar un movimiento responde 201 aunque falle el guardado de la regeneración", async () => {
    const asset = await withContribution();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchInstrumentHistory).mockRejectedValue(new TypeError("forma inesperada"));
    const original = ManualAssetModel.prototype.save;
    let calls = 0;
    vi.spyOn(ManualAssetModel.prototype, "save").mockImplementation(function save(this: InstanceType<typeof ManualAssetModel>, ...args: Parameters<typeof original>) {
      calls += 1;
      if (calls > 1) return Promise.reject(new Error("version"));
      return original.apply(this, args);
    } as typeof original);

    const res = await addMovement(asset.id, contribution);

    expect(res.status).toBe(201);
    expect((res.body as ManualAssetDTO).movimientos).toHaveLength(2);
    expect((await stored(asset.id)).instrumento?.pendiente).toBe(true);
  });
});
