import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
vi.mock("../../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn() }));
import { investmentsDtoSchema, netWorthDtoSchema, type ManualAssetDTO } from "@ledgerly/shared";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { createApp } from "../app.js";
import { AutoCouponModel, MacroSeriesModel, ManualAssetModel, StatementModel, TransactionModel } from "../../db/models.js";
import { fetchMepRate, fetchOficialRate } from "../../fx/dollarRate.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const NO_USD = "No hay cotización del dólar oficial. Actualizá los datos con el botón de la barra superior.";
const INVALID = "Datos del activo inválidos";
const MISSING_ID = "66f000000000000000000000";
const AHORROS = { nombre: "Ahorros", tipo: "ahorro", moneda: "USD", valuacion: { fecha: "2026-10-01", monto: 5000 } };
const BINANCE = { nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", valuacion: { fecha: "2026-10-01", monto: 1000 } };
const NOT_INVESTMENT = "Solo las inversiones llevan aportes y retiros";
const CLASS_REQUIRED = "Elegí la clase de la inversión";
const CLASS_ONLY_INVESTMENT = "Solo las inversiones llevan clase";
const HAS_MOVEMENTS = "Tiene aportes o retiros anotados: borralos antes de cambiar el tipo";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-10-03T12:00:00Z"));
  vi.mocked(fetchOficialRate).mockReset();
  vi.mocked(fetchMepRate).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const createAsset = (body: object) => auth.api.post("/api/net-worth/assets").send(body);
const patchAsset = (id: string, body: object) => auth.api.patch(`/api/net-worth/assets/${id}`).send(body);
const createdAhorros = async (): Promise<ManualAssetDTO> => (await createAsset(AHORROS)).body as ManualAssetDTO;
const createdBinance = async (extra: object = {}): Promise<ManualAssetDTO> =>
  (await createAsset({ ...BINANCE, ...extra })).body as ManualAssetDTO;
const addMovement = (id: string, body: object) => auth.api.post(`/api/net-worth/assets/${id}/movements`).send(body);

const createAutoCoupon = (cuotaNro: number, fechaEmision: string, valorMovil: number) =>
  AutoCouponModel.create({
    userId: auth.userId,
    grupo: "1000", orden: "1", cuotaNro, plan: "A", fechaEmision: new Date(fechaEmision),
    fechaVencimiento: new Date(fechaEmision), comprobante: `C-${cuotaNro}`, modelo: "MODELO X", valorMovil,
    conceptos: [], totalAPagar: 100_000, sourceFileName: `auto-${cuotaNro}.pdf`, sourceHash: `auto-${cuotaNro}`,
  });

const createStatementWithInstallment = async () => {
  const statement = await StatementModel.create({
    userId: auth.userId,
    issuer: "icbc", cardLabel: "ICBC", last4: null, closingDate: new Date("2026-09-25"), dueDate: null,
    totals: {
      totalConsumos: { ars: 0, usd: 0 }, saldoActual: { ars: 0, usd: 0 },
      pagoMinimo: { ars: 0, usd: 0 }, saldoAnterior: { ars: 0, usd: 0 },
    },
    sourceFileName: "resumen.pdf", sourceHash: "resumen", pageCount: 1, parserVersion: "1.0.0",
    needsReview: false, reconciliation: { ok: true, entries: [] },
  });
  await TransactionModel.create({
    userId: auth.userId,
    statementId: statement._id, issuer: "icbc", cardLabel: "ICBC", date: new Date("2026-08-10"),
    descriptionRaw: "TIENDA", merchant: "TIENDA", category: "Hogar", categorySource: "rule", amount: 10_000,
    currency: "ARS", direction: "debit", type: "purchase", isInstallment: true, installmentCurrent: 3,
    installmentTotal: 6, comprobante: "1", fingerprint: "f1",
  });
};

describe("GET /api/net-worth", () => {
  it("sin nada responde 204 sin pedir el dólar", async () => {
    const res = await auth.api.get("/api/net-worth");
    expect(res.status).toBe(204);
    expect(fetchOficialRate).not.toHaveBeenCalled();
  });

  it("arma la foto y la evolución con lo importado y lo cargado a mano", async () => {
    await createAutoCoupon(30, "2026-09-18", 12_000_000);
    await createStatementWithInstallment();
    await createAsset(AHORROS);
    await MacroSeriesModel.insertMany([
      { serie: "usd_oficial", fecha: "2026-09-15", valor: 950 },
      { serie: "usd_oficial", fecha: "2026-10-02", valor: 1000 },
      { serie: "uva", fecha: "2026-10-03", valor: 2000 },
    ]);
    const res = await auth.api.get("/api/net-worth");
    expect(res.status).toBe(200);
    const dto = netWorthDtoSchema.parse(res.body);
    expect(dto).toMatchObject({ fecha: "2026-10-03", usdOficial: 1000, usdOficialFecha: "2026-10-02", uva: null, uvaFecha: null });
    expect(dto.items.map((item) => item.fuente)).toEqual(["auto", "manual", "plan_auto", "tarjeta"]);
    expect(dto.totales.netoArs).toBe(12_000_000 + 5_000_000 - 9_000_000 - 30_000);
    expect(dto.evolucion.map((mes) => mes.periodo)).toEqual(["2026-09", "2026-10"]);
    expect(dto.evolucion[1]).toMatchObject(dto.totales);
    expect(dto.activosManuales).toEqual([
      expect.objectContaining({ nombre: "Ahorros", valuaciones: [{ fecha: "2026-10-01", monto: 5000 }] }),
    ]);
    expect(fetchOficialRate).not.toHaveBeenCalled();
  });

  it("sin dólar en la serie lo pide para hoy", async () => {
    await createAsset(AHORROS);
    vi.mocked(fetchOficialRate).mockResolvedValue(1200);
    const res = await auth.api.get("/api/net-worth");
    expect(fetchOficialRate).toHaveBeenCalledWith("2026-10-03");
    expect(res.body).toMatchObject({ usdOficial: 1200, usdOficialFecha: "2026-10-03" });
  });

  it("sin dólar en ningún lado responde 503 con el mensaje", async () => {
    await createAsset(AHORROS);
    vi.mocked(fetchOficialRate).mockResolvedValue(null);
    const res = await auth.api.get("/api/net-worth");
    expect(res.status).toBe(503);
    expect(res.body.error).toBe(NO_USD);
  });
});

describe("POST /api/net-worth/assets", () => {
  it("crea el activo con su primera valuación y el nombre recortado", async () => {
    const res = await createAsset({ ...AHORROS, nombre: "  Ahorros  " });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String), nombre: "Ahorros", tipo: "ahorro", moneda: "USD", clase: null,
      valuaciones: [{ fecha: "2026-10-01", monto: 5000 }], movimientos: [], instrumento: null,
    });
    expect(await ManualAssetModel.countDocuments({ userId: auth.userId })).toBe(1);
  });

  it.each([
    ["nombre en blanco", { ...AHORROS, nombre: "   " }, INVALID],
    ["tipo inválido", { ...AHORROS, tipo: "cripto" }, INVALID],
    ["monto negativo", { ...AHORROS, valuacion: { fecha: "2026-10-01", monto: -1 } }, INVALID],
    ["fecha inválida", { ...AHORROS, valuacion: { fecha: "2026-02-30", monto: 1 } }, INVALID],
    ["fecha futura", { ...AHORROS, valuacion: { fecha: "2026-10-04", monto: 1 } }, "La fecha de valuación no puede ser futura"],
  ])("rechaza %s con 400", async (_caso, body, mensaje) => {
    const res = await createAsset(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(mensaje);
    expect(await ManualAssetModel.countDocuments({ userId: auth.userId })).toBe(0);
  });
});

describe("PATCH /api/net-worth/assets/:id", () => {
  it("cambia nombre y tipo", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { nombre: "Dólares", tipo: "plazo_fijo" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, nombre: "Dólares", tipo: "plazo_fijo", moneda: "USD" });
  });

  it("agrega una valuación con fecha nueva en orden", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { valuacion: { fecha: "2026-09-01", monto: 4000 } });
    expect(res.body.valuaciones).toEqual([{ fecha: "2026-09-01", monto: 4000 }, { fecha: "2026-10-01", monto: 5000 }]);
  });

  it("con la fecha de una existente la reemplaza", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { valuacion: { fecha: "2026-10-01", monto: 5500 } });
    expect(res.body.valuaciones).toEqual([{ fecha: "2026-10-01", monto: 5500 }]);
  });

  it("con body vacío no cambia nada", async () => {
    const created = await createdAhorros();
    const res = await patchAsset(created.id, {});
    expect(res.status).toBe(200);
    expect(res.body).toEqual(created);
  });

  it("no deja cambiar la moneda", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { moneda: "ARS" });
    expect(res.status).toBe(400);
    expect((await ManualAssetModel.findOne({ _id: id, userId: auth.userId }))?.moneda).toBe("USD");
  });

  it("rechaza una fecha futura", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { valuacion: { fecha: "2026-10-04", monto: 1 } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("La fecha de valuación no puede ser futura");
  });

  it("con un id inexistente o mal formado responde 404", async () => {
    expect((await patchAsset(MISSING_ID, { nombre: "X" })).status).toBe(404);
    const malformed = await patchAsset("no-es-un-id", { nombre: "X" });
    expect(malformed.status).toBe(404);
    expect(malformed.body.error).toBe("Activo no encontrado");
  });
});

describe("DELETE /api/net-worth/assets/:id", () => {
  it("borra el activo y deja de aparecer", async () => {
    const { id } = await createdAhorros();
    expect((await auth.api.delete(`/api/net-worth/assets/${id}`)).status).toBe(204);
    expect(await ManualAssetModel.countDocuments({ userId: auth.userId })).toBe(0);
    expect((await auth.api.get("/api/net-worth")).status).toBe(204);
  });

  it("con un id que no existe responde 204 igual", async () => {
    expect((await auth.api.delete(`/api/net-worth/assets/${MISSING_ID}`)).status).toBe(204);
    expect((await auth.api.delete("/api/net-worth/assets/no-es-un-id")).status).toBe(204);
  });
});

describe("DELETE /api/net-worth/assets/:id/valuations/:fecha", () => {
  const withTwoValuations = async (): Promise<string> => {
    const { id } = await createdAhorros();
    await patchAsset(id, { valuacion: { fecha: "2026-09-01", monto: 4000 } });
    return id;
  };

  it("borra esa valuación", async () => {
    const id = await withTwoValuations();
    const res = await auth.api.delete(`/api/net-worth/assets/${id}/valuations/2026-09-01`);
    expect(res.status).toBe(200);
    expect(res.body.valuaciones).toEqual([{ fecha: "2026-10-01", monto: 5000 }]);
  });

  it("no deja borrar la única", async () => {
    const { id } = await createdAhorros();
    const res = await auth.api.delete(`/api/net-worth/assets/${id}/valuations/2026-10-01`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("No se puede borrar la única valuación: borrá el activo");
  });

  it("con una fecha que no existe responde 404", async () => {
    const id = await withTwoValuations();
    const res = await auth.api.delete(`/api/net-worth/assets/${id}/valuations/2026-08-01`);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Valuación no encontrada");
  });

  it("con un activo inexistente o mal formado responde 404", async () => {
    expect((await auth.api.delete(`/api/net-worth/assets/${MISSING_ID}/valuations/2026-10-01`)).status).toBe(404);
    expect((await auth.api.delete("/api/net-worth/assets/x/valuations/2026-10-01")).status).toBe(404);
  });
});

describe("inversiones: clase y movimientos", () => {
  it("el alta con aporteInicial anota el aporte del mismo día", async () => {
    const res = await createAsset({ ...BINANCE, aporteInicial: true });
    expect(res.status).toBe(201);
    expect(res.body.clase).toBe("cripto");
    expect(res.body.movimientos).toEqual([{ id: expect.any(String), fecha: "2026-10-01", tipo: "aporte", monto: 1000, cantidad: null }]);
  });

  it("agrega un aporte y, con valor, la valuación de ese día", async () => {
    const { id } = await createdBinance();
    const res = await addMovement(id, { fecha: "2026-10-02", tipo: "aporte", monto: 500, valor: 1600 });
    expect(res.status).toBe(201);
    expect(res.body.movimientos).toEqual([{ id: expect.any(String), fecha: "2026-10-02", tipo: "aporte", monto: 500, cantidad: null }]);
    expect(res.body.valuaciones).toEqual([{ fecha: "2026-10-01", monto: 1000 }, { fecha: "2026-10-02", monto: 1600 }]);
  });

  it.each([
    ["un monto en cero", { fecha: "2026-10-02", tipo: "aporte", monto: 0 }, "Datos del movimiento inválidos"],
    ["una fecha futura", { fecha: "2026-10-04", tipo: "aporte", monto: 1 }, "La fecha del movimiento no puede ser futura"],
  ])("rechaza %s con 400", async (_caso, body, mensaje) => {
    const { id } = await createdBinance();
    const res = await addMovement(id, body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(mensaje);
  });

  it("un activo que no es inversión no lleva movimientos", async () => {
    const { id } = await createdAhorros();
    const res = await addMovement(id, { fecha: "2026-10-02", tipo: "aporte", monto: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(NOT_INVESTMENT);
  });

  it("un movimiento sobre un activo inexistente responde 404", async () => {
    expect((await addMovement(MISSING_ID, { fecha: "2026-10-02", tipo: "aporte", monto: 1 })).status).toBe(404);
  });

  it("borra un movimiento y con un id que no existe responde 404", async () => {
    const { id, movimientos } = await createdBinance({ aporteInicial: true });
    const res = await auth.api.delete(`/api/net-worth/assets/${id}/movements/${movimientos[0].id}`);
    expect(res.status).toBe(200);
    expect(res.body.movimientos).toEqual([]);
    const missing = await auth.api.delete(`/api/net-worth/assets/${id}/movements/${MISSING_ID}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe("Movimiento no encontrado");
  });

  const patchMovement = (id: string, movementId: string, body: object) =>
    auth.api.patch(`/api/net-worth/assets/${id}/movements/${movementId}`).send(body);

  it("corrige un movimiento y conserva su id", async () => {
    const { id, movimientos, valuaciones } = await createdBinance({ aporteInicial: true });
    const res = await patchMovement(id, movimientos[0].id, { fecha: "2026-10-02", tipo: "retiro", monto: 300 });
    expect(res.status).toBe(200);
    expect(res.body.movimientos).toEqual([{ id: movimientos[0].id, fecha: "2026-10-02", tipo: "retiro", monto: 300, cantidad: null }]);
    expect(res.body.valuaciones).toEqual(valuaciones);
  });

  it.each([
    ["un monto en cero", { fecha: "2026-10-02", tipo: "aporte", monto: 0 }, "Datos del movimiento inválidos"],
    ["un campo de más", { fecha: "2026-10-02", tipo: "aporte", monto: 1, valor: 1 }, "Datos del movimiento inválidos"],
    ["una fecha futura", { fecha: "2026-10-04", tipo: "aporte", monto: 1 }, "La fecha del movimiento no puede ser futura"],
  ])("al corregir rechaza %s con 400", async (_caso, body, mensaje) => {
    const { id, movimientos } = await createdBinance({ aporteInicial: true });
    const res = await patchMovement(id, movimientos[0].id, body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(mensaje);
  });

  it("al corregir, un movimiento de otra inversión o inexistente responde 404", async () => {
    const { id } = await createdBinance({ aporteInicial: true });
    const otra = await createdBinance({ nombre: "Otra", aporteInicial: true });
    const body = { fecha: "2026-10-02", tipo: "aporte", monto: 1 };
    const ajeno = await patchMovement(id, otra.movimientos[0].id, body);
    expect(ajeno.status).toBe(404);
    expect(ajeno.body.error).toBe("Movimiento no encontrado");
    const intacta = await ManualAssetModel.findOne({ _id: otra.id, userId: auth.userId }).lean();
    expect(intacta?.movimientos.map(({ fecha, tipo, monto }) => ({ fecha, tipo, monto })))
      .toEqual(otra.movimientos.map(({ fecha, tipo, monto }) => ({ fecha, tipo, monto })));
    expect((await patchMovement(id, MISSING_ID, body)).status).toBe(404);
    expect((await patchMovement(MISSING_ID, MISSING_ID, body)).status).toBe(404);
  });

  it("pasar a inversión exige clase", async () => {
    const { id } = await createdAhorros();
    const sinClase = await patchAsset(id, { tipo: "inversion" });
    expect(sinClase.status).toBe(400);
    expect(sinClase.body.error).toBe(CLASS_REQUIRED);
    const conClase = await patchAsset(id, { tipo: "inversion", clase: "bonos" });
    expect(conClase.status).toBe(200);
    expect(conClase.body).toMatchObject({ tipo: "inversion", clase: "bonos" });
  });

  it("solo las inversiones llevan clase", async () => {
    const { id } = await createdAhorros();
    const res = await patchAsset(id, { clase: "bonos" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(CLASS_ONLY_INVESTMENT);
  });

  it("no deja cambiar el tipo de una inversión con movimientos", async () => {
    const { id } = await createdBinance({ aporteInicial: true });
    const res = await patchAsset(id, { tipo: "ahorro" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(HAS_MOVEMENTS);
  });

  it("al dejar de ser inversión pierde la clase", async () => {
    const { id } = await createdBinance();
    const res = await patchAsset(id, { tipo: "ahorro" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tipo: "ahorro", clase: null });
  });

  it("una inversión vieja sin clase acepta una valuación nueva", async () => {
    const { insertedId } = await ManualAssetModel.collection.insertOne({
      userId: auth.userId, nombre: "Vieja", tipo: "inversion", moneda: "ARS", valuaciones: [{ fecha: "2026-09-01", monto: 10 }],
    });
    const res = await patchAsset(insertedId.toString(), { valuacion: { fecha: "2026-10-01", monto: 20 } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ clase: null, movimientos: [] });
    expect(res.body.valuaciones).toHaveLength(2);
  });
});

describe("GET /api/net-worth/investments", () => {
  const NO_MEP = "No hay cotización del dólar MEP. Actualizá los datos con el botón de la barra superior.";
  const INVALID_PERIOD = "Período inválido";
  const MEP_POINTS = [
    { serie: "usd_mep", fecha: "2026-01-01", valor: 1000 },
    { serie: "usd_mep", fecha: "2026-06-10", valor: 1200 },
    { serie: "usd_mep", fecha: "2026-11-30", valor: 1500 },
  ];

  const createBonos = () => ManualAssetModel.create({
    userId: auth.userId, nombre: "Bonos", tipo: "inversion", moneda: "ARS", clase: "bonos",
    valuaciones: [{ fecha: "2026-01-01", monto: 1_000_000 }, { fecha: "2026-11-30", monto: 1_800_000 }],
    movimientos: [{ fecha: "2026-06-10", tipo: "aporte", monto: 500_000 }],
  });

  const getInvestments = (query = "") => auth.api.get(`/api/net-worth/investments${query}`);

  beforeEach(() => {
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  });

  it("sin inversiones responde 204 sin pedir el MEP", async () => {
    await createAsset(AHORROS);
    const res = await getInvestments();
    expect(res.status).toBe(204);
    expect(fetchMepRate).not.toHaveBeenCalled();
  });

  it("arma el puente del período con el MEP de la serie", async () => {
    await createBonos();
    await MacroSeriesModel.insertMany(MEP_POINTS);
    const res = await getInvestments("?desde=2026-01-01&hasta=2026-12-01");
    expect(res.status).toBe(200);
    const dto = investmentsDtoSchema.parse(res.body);
    expect(dto.total.ganancia.ars).toBe(300_000);
    expect(dto.mep).toEqual({ fecha: "2026-11-30", valor: 1500 });
    expect(dto.clases.map(({ clase }) => clase)).toEqual(["bonos"]);
    expect(fetchMepRate).not.toHaveBeenCalled();
  });

  it("sin desde arranca en la primera fecha de las inversiones y recorta hasta a hoy", async () => {
    await createBonos();
    await MacroSeriesModel.insertMany(MEP_POINTS);
    const res = await getInvestments("?hasta=2027-01-01");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ desde: "2026-01-01", hasta: "2026-12-01" });
  });

  it("rechaza una fecha mal formada con 400", async () => {
    await createBonos();
    const res = await getInvestments("?desde=2026-02-30");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(INVALID_PERIOD);
  });

  it("un año que todavía no empezó devuelve el período vacío", async () => {
    await createBonos();
    await MacroSeriesModel.insertMany(MEP_POINTS);
    const res = await getInvestments("?desde=2027-01-01&hasta=2026-12-01");
    expect(res.status).toBe(200);
    expect(res.body.clases).toEqual([]);
    expect(res.body.activos).toHaveLength(1);
  });

  it("sin MEP en la serie ni en vivo responde 503", async () => {
    await createBonos();
    vi.mocked(fetchMepRate).mockResolvedValue(null);
    const res = await getInvestments();
    expect(res.status).toBe(503);
    expect(res.body.error).toBe(NO_MEP);
  });

  it("con la serie vieja pide el MEP en vivo", async () => {
    await createBonos();
    await MacroSeriesModel.create({ serie: "usd_mep", fecha: "2025-11-20", valor: 1100 });
    vi.mocked(fetchMepRate).mockResolvedValue(1700);
    const res = await getInvestments();
    expect(res.status).toBe(200);
    expect(res.body.mep).toEqual({ fecha: "2026-12-01", valor: 1700 });
  });

  it("una inversión vieja sin clase aparece en Otras", async () => {
    await ManualAssetModel.collection.insertOne({
      userId: auth.userId, nombre: "Vieja", tipo: "inversion", moneda: "ARS", valuaciones: [{ fecha: "2026-11-30", monto: 10 }],
    });
    await MacroSeriesModel.insertMany(MEP_POINTS);
    const res = await getInvestments();
    expect(res.status).toBe(200);
    expect(res.body.clases.map((clase: { clase: string | null }) => clase.clase)).toEqual([null]);
  });

  it("un período sin valores devuelve las clases vacías y los activos", async () => {
    await createBonos();
    await MacroSeriesModel.insertMany(MEP_POINTS);
    vi.mocked(fetchMepRate).mockResolvedValue(900);
    const res = await getInvestments("?desde=2025-01-01&hasta=2025-12-31");
    expect(res.status).toBe(200);
    expect(res.body.clases).toEqual([]);
    expect(res.body.activos.map(({ nombre }: ManualAssetDTO) => nombre)).toEqual(["Bonos"]);
  });
});
