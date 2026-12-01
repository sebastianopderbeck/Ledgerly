import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import { cashFlowDtoSchema, type CashFlowDTO } from "@ledgerly/shared";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { createApp } from "../app.js";
import {
  AutoCouponModel, CardServiceModel, FixedServiceModel, HiddenSubscriptionModel, InflationRateModel, MacroSeriesModel,
  MortgageCouponModel, PayslipModel, StatementModel, TransactionModel,
} from "../../db/models.js";
import { merchantKey } from "../../stats/merchantKey.js";
import { ownedBy } from "../../testing/ownedBy.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const money = (ars: number, usd = 0) => ({ ars, usd });

const visa = (closing: string, due: string, saldo: number, usd = 0) => ({
  issuer: "visa_signature",
  cardLabel: "Visa Signature",
  last4: "0000",
  closingDate: new Date(closing),
  dueDate: new Date(due),
  totals: { totalConsumos: money(saldo, usd), saldoActual: money(saldo, usd), pagoMinimo: money(0), saldoAnterior: money(0) },
  sourceFileName: `visa-${closing}.pdf`,
  sourceHash: `visa-${closing}`,
  pageCount: 1,
  parserVersion: "1",
  needsReview: false,
  reconciliation: { ok: true, entries: [] },
});

const recibo = (periodo: string, fechaPago: string, neto: number) => ({
  periodo,
  tipo: "mensual",
  fechaPago: new Date(fechaPago),
  cuil: "20-00000000-0",
  remunerativo: neto,
  noRemunerativo: 0,
  descuentos: 0,
  brutoTotal: neto,
  neto,
  sourceFileName: `recibo-${periodo}.pdf`,
  sourceHash: `recibo-${periodo}`,
});

const cuponAuto = (cuotaNro: number, vencimiento: string, valorMovil: number, totalAPagar: number) => ({
  grupo: "1000", orden: "1", cuotaNro, plan: "X", fechaEmision: new Date(vencimiento),
  fechaVencimiento: new Date(vencimiento), comprobante: String(cuotaNro), modelo: "AUTO DE PRUEBA", valorMovil,
  conceptos: [], totalAPagar, sourceFileName: `auto-${cuotaNro}.pdf`, sourceHash: `auto-${cuotaNro}`,
});

const seed = async () => {
  await PayslipModel.create(ownedBy(auth.userId, [recibo("2026-08", "2026-08-31", 1_000_000), recibo("2026-09", "2026-09-30", 1_100_000)]));
  const statements = await StatementModel.create(ownedBy(auth.userId, [
    visa("2026-07-31", "2026-08-11", 400_000),
    visa("2026-08-28", "2026-09-09", 450_000, 20),
    visa("2026-10-02", "2026-10-13", 500_000),
  ]));
  await TransactionModel.create({
    userId: auth.userId,
    statementId: statements[2]._id, issuer: "visa_signature", cardLabel: "Visa Signature", date: new Date("2026-08-20"),
    descriptionRaw: "COMERCIO EN CUOTAS", merchant: "COMERCIO", category: "Hogar", categorySource: "rule",
    amount: 30_000, currency: "ARS", direction: "debit", type: "purchase", isInstallment: true,
    installmentCurrent: 2, installmentTotal: 4, comprobante: "1", fingerprint: "cuota-1",
  });
  await MacroSeriesModel.create({ serie: "usd_oficial", fecha: "2026-09-08", valor: 1_400 });
  await MortgageCouponModel.create({
    userId: auth.userId,
    prestamoNro: "0000000001", cuotaNro: 12, fechaDebito: new Date("2026-09-17"), capital: 100_000, intereses: 200_000,
    seguroIncendio: 0, totalDebitado: 300_000, cuotaPuraUva: 300, cotizacionUva: 1_000, tea: 12.68, tna: 12, cft: 0,
    sourceFileName: "cupon-12.pdf", sourceHash: "cupon-12",
  });
  await AutoCouponModel.create({ ...cuponAuto(20, "2026-09-10", 20_000_000, 150_000), userId: auth.userId });
  return statements;
};

const mesDe = (flow: CashFlowDTO, mes: string) => flow.meses.find((item) => item.mes === mes);

describe("GET /api/cash-flow", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-03T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const suscripcionVisa = async (cobros: [string, unknown][]) => {
    await TransactionModel.insertMany(ownedBy(auth.userId, cobros.map(([fecha, statementId], index) => ({
      statementId, issuer: "visa_signature", cardLabel: "Visa Signature", date: new Date(fecha),
      descriptionRaw: "STREAMBOX", merchant: "STREAMBOX", category: "Suscripciones", categorySource: "rule",
      amount: 5_000, currency: "ARS", direction: "debit", type: "purchase", isInstallment: false,
      installmentCurrent: null, installmentTotal: null, comprobante: null, fingerprint: `streambox-${index}`,
    }))));
  };

  it("resta los servicios cargados, con defaults para los documentos viejos", async () => {
    await seed();
    await FixedServiceModel.create({
      userId: auth.userId,
      nombre: "Luz", monto: 30_000, cadencia: "mensual", desde: "2026-09", hasta: null, montoDesde: "2026-09",
    });
    await FixedServiceModel.collection.insertOne({ userId: auth.userId, nombre: "Gas", monto: 10_000, desde: "2026-10" });
    await FixedServiceModel.create({
      userId: auth.userId,
      nombre: "ABL", monto: 120_000, cadencia: "anual", desde: "2026-12", hasta: null, montoDesde: "2026-10",
    });
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-08")?.servicios).toBe(0);
    expect(mesDe(flow, "2026-09")).toMatchObject({ servicios: 30_000, egresos: 958_000, margen: 142_000 });
    expect(mesDe(flow, "2026-10")?.servicios).toBe(40_000);
    expect(mesDe(flow, "2026-11")?.servicios).toBe(40_000);
    expect(mesDe(flow, "2026-12")?.servicios).toBe(160_000);
    expect(mesDe(flow, "2027-01")?.servicios).toBe(40_000);
    expect(mesDe(flow, "2026-11")?.estimados).toContain("Servicios (último monto)");
  });

  const cobrosEnSusResumenes = (statements: { _id: unknown }[]): [string, unknown][] => [
    ["2026-07-20", statements[0]._id], ["2026-08-20", statements[1]._id], ["2026-09-20", statements[2]._id],
  ];

  it("separa las suscripciones de cada resumen y las proyecta en su columna", async () => {
    const statements = await seed();
    await suscripcionVisa(cobrosEnSusResumenes(statements));
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-08")).toMatchObject({ tarjetas: 395_000, suscripciones: 5_000, egresos: 400_000 });
    expect(mesDe(flow, "2026-09")).toMatchObject({ tarjetas: 473_000, suscripciones: 5_000 });
    expect(mesDe(flow, "2026-10")).toMatchObject({ tarjetas: 495_000, suscripciones: 5_000 });
    expect(mesDe(flow, "2026-11")).toMatchObject({ tarjetas: 30_000, suscripciones: 5_000 });
    expect(mesDe(flow, "2026-12")).toMatchObject({ tarjetas: 30_000, suscripciones: 5_000 });
    expect(mesDe(flow, "2027-01")).toMatchObject({ tarjetas: 0, suscripciones: 5_000 });
    expect(mesDe(flow, "2026-11")?.estimados).toEqual(expect.arrayContaining([
      "Visa Signature (solo cuotas)", "Suscripciones (último cobro)",
    ]));
  });

  it("deja una suscripción oculta en Tarjetas", async () => {
    const statements = await seed();
    await suscripcionVisa(cobrosEnSusResumenes(statements));
    await HiddenSubscriptionModel.create({ userId: auth.userId, key: merchantKey("STREAMBOX") });
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-10")).toMatchObject({ tarjetas: 500_000, suscripciones: 0 });
    expect(mesDe(flow, "2026-11")).toMatchObject({ tarjetas: 30_000, suscripciones: 0 });
    expect(mesDe(flow, "2026-11")?.estimados).not.toContain("Suscripciones (último cobro)");
  });

  it("separa una cortada en los meses en que se cobró y no la proyecta", async () => {
    const statements = await seed();
    await suscripcionVisa([
      ["2026-05-20", new Types.ObjectId()], ["2026-06-20", new Types.ObjectId()], ["2026-07-20", statements[0]._id],
    ]);
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-08")).toMatchObject({ tarjetas: 395_000, suscripciones: 5_000 });
    expect(mesDe(flow, "2026-11")).toMatchObject({ tarjetas: 30_000, suscripciones: 0 });
  });

  const gascoVisa = async (cobros: [string, unknown][]) => {
    await TransactionModel.insertMany(ownedBy(auth.userId, cobros.map(([fecha, statementId], index) => ({
      statementId, issuer: "visa_signature", cardLabel: "Visa Signature", date: new Date(fecha),
      descriptionRaw: "GASCO", merchant: "GASCO", category: "Servicios", categorySource: "rule",
      amount: 20_000, currency: "ARS", direction: "debit", type: "purchase", isInstallment: false,
      installmentCurrent: null, installmentTotal: null, comprobante: null, fingerprint: `gasco-${index}`,
    }))));
  };

  it("pasa los cargos de un servicio de tarjeta a Servicios y lo proyecta", async () => {
    const statements = await seed();
    await gascoVisa([["2026-08-20", statements[1]._id], ["2026-09-20", statements[2]._id]]);
    const sinMarca = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    for (const mes of ["2026-09", "2026-10", "2026-11"]) expect(mesDe(sinMarca, mes)?.servicios).toBe(0);
    await CardServiceModel.create({ userId: auth.userId, key: "GASCO" });
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-09")).toMatchObject({ tarjetas: 458_000, servicios: 20_000, egresos: mesDe(sinMarca, "2026-09")?.egresos });
    expect(mesDe(flow, "2026-10")).toMatchObject({ tarjetas: 480_000, servicios: 20_000, egresos: mesDe(sinMarca, "2026-10")?.egresos });
    expect(mesDe(flow, "2026-11")).toMatchObject({ tarjetas: 30_000, servicios: 20_000 });
    expect(mesDe(flow, "2026-11")?.estimados).toContain("Servicios (último monto)");
  });

  it("la cuota del auto pagada con la tarjeta no se resta dos veces", async () => {
    const statements = await seed();
    await TransactionModel.create({
      userId: auth.userId,
      statementId: statements[1]._id, issuer: "visa_signature", cardLabel: "Visa Signature", date: new Date("2026-08-25"),
      descriptionRaw: "PLAN DE AHORRO AUTO", merchant: "PLAN DE AHORRO AUTO", category: "Auto", categorySource: "rule",
      amount: 150_000, currency: "ARS", direction: "debit", type: "purchase", isInstallment: false,
      installmentCurrent: null, installmentTotal: null, comprobante: null, fingerprint: "plan-auto-20",
    });
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-09")).toMatchObject({ tarjetas: 328_000, auto: 150_000, margen: 322_000 });
  });

  it("con la base vacía no hay flujo", async () => {
    const res = await auth.api.get("/api/cash-flow");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mesActual: "2026-10", meses: [] });
  });

  it("arma la historia y la proyección desde los documentos importados", async () => {
    await seed();
    const res = await auth.api.get("/api/cash-flow");
    expect(res.status).toBe(200);
    const flow = cashFlowDtoSchema.parse(res.body);
    expect(flow.mesActual).toBe("2026-10");
    expect(flow.meses.map((mes) => mes.mes)).toEqual([
      "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03",
    ]);
    expect(mesDe(flow, "2026-09")).toMatchObject({
      estado: "completo", ingreso: 1_100_000, tarjetas: 478_000, hipoteca: 300_000, auto: 150_000, margen: 172_000,
    });
    expect(mesDe(flow, "2026-10")).toMatchObject({ estado: "en_curso", tarjetas: 500_000, hipoteca: 300_000, auto: 150_000 });
    expect(mesDe(flow, "2026-11")?.tarjetas).toBe(30_000);
    expect(mesDe(flow, "2026-12")?.tarjetas).toBe(30_000);
    expect(mesDe(flow, "2027-01")?.tarjetas).toBe(0);
    expect(mesDe(flow, "2026-11")?.estimados).toContain("Visa Signature (solo cuotas)");
  });

  it("proyecta la hipoteca con el aumento de la UVA y el auto con el de su valor móvil", async () => {
    await seed();
    await MacroSeriesModel.create([
      { serie: "uva", fecha: "2026-07-03", valor: 1_000 },
      { serie: "uva", fecha: "2026-10-03", valor: 1_061.208 },
    ]);
    await AutoCouponModel.create({ ...cuponAuto(19, "2026-08-10", 16_000_000, 140_000), userId: auth.userId });
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-10")?.hipoteca).toBeCloseTo(306_000, 6);
    expect(mesDe(flow, "2026-10")?.auto).toBeCloseTo(187_500, 6);
    expect(mesDe(flow, "2026-10")?.estimados).toEqual(
      expect.arrayContaining(["Hipoteca (última cuota +2,0% por mes)", "Auto (último cupón +25,0% por mes)"]),
    );
  });

  it("proyecta el aumento de enero con el IPC publicado y el último REM para lo que falta", async () => {
    await seed();
    await InflationRateModel.create([{ periodo: "2026-08", variacionMensual: 1.7 }, { periodo: "2026-09", variacionMensual: 2 }]);
    await MacroSeriesModel.create([
      { serie: "rem_12m", fecha: "2026-08-31", valor: 40 },
      { serie: "rem_12m", fecha: "2026-09-30", valor: 26.8242 },
    ]);
    const flow = cashFlowDtoSchema.parse((await auth.api.get("/api/cash-flow")).body);
    expect(mesDe(flow, "2026-12")?.ingreso).toBe(1_650_000);
    expect(mesDe(flow, "2027-01")?.ingreso).toBeCloseTo(1_100_000 * 1.02 ** 4, 0);
    expect(mesDe(flow, "2027-01")?.estimados[0]).toBe("Sueldo (último neto +8,2% por aumento de enero · IPC esperado del REM)");
  });
});
