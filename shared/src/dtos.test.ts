import { describe, it, expect } from "vitest";
import {
  mortgageCouponDtoSchema, creditSummaryDtoSchema, importResultUnionSchema, inflationRateDtoSchema,
  importedFileKindSchema, tradingDtoSchema, tradingFlowsDtoSchema,
} from "./dtos.js";

describe("mortgageCouponDtoSchema", () => {
  it("valida un cupón", () => {
    const dto = {
      id: "x", prestamoNro: "0405727408", cuotaNro: 1, fechaDebito: "2025-08-18",
      capital: 184689.39, intereses: 903304.93, seguroIncendio: 9693.61, totalDebitado: 1097687.93,
      cuotaPuraUva: 699.6, cotizacionUva: 1555.16, capitalUva: 118.76, interesUva: 580.84,
      tea: 9.27, tna: 8.9, cft: 0,
      tipoCambioUsd: 1350.5, tipoCambioSource: "api", totalUsd: 1044.58,
    };
    expect(mortgageCouponDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("inflationRateDtoSchema", () => {
  it("valida un punto de inflación mensual", () => {
    const dto = { periodo: "2025-01", variacionMensual: 2.2 };
    expect(inflationRateDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("creditSummaryDtoSchema", () => {
  it("valida el resumen de avance", () => {
    const dto = {
      prestamoNro: "0405727408", cuotasPagadas: 11, cuotasTotales: 240,
      totalPagado: 1, capitalPagado: 1, interesPagado: 1, seguroPagado: 1,
      capitalOriginalUva: 1, capitalAmortizadoUva: 1, capitalPendienteUva: 1, capitalPendientePesos: 1,
      porcentajeAvanceCapital: 0.017, cotizacionUvaActual: 1998.77, cuotaPuraUva: 699.6, tna: 8.9,
      tasaRealMensual: 0.0074,
    };
    expect(creditSummaryDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("importResultUnionSchema", () => {
  it("discrimina por kind", () => {
    const coupon = { kind: "coupon", status: "imported", coupon: {
      id: "x", prestamoNro: "1", cuotaNro: 1, fechaDebito: "2025-08-18", capital: 1, intereses: 1,
      seguroIncendio: 1, totalDebitado: 1, cuotaPuraUva: 1, cotizacionUva: 1, capitalUva: 1, interesUva: 1,
      tea: 1, tna: 1, cft: 0,
      tipoCambioUsd: null, tipoCambioSource: null, totalUsd: null } };
    expect(importResultUnionSchema.parse(coupon).kind).toBe("coupon");
  });
});

import { autoCouponDtoSchema, autoSummaryDtoSchema } from "./dtos.js";

describe("autoCouponDtoSchema", () => {
  it("valida un cupón de auto con conceptos", () => {
    const dto = {
      id: "x", grupo: "3684", orden: "97", cuotaNro: 2, plan: "K",
      fechaEmision: "2024-10-18", fechaVencimiento: "2024-11-11", comprobante: "000062757060",
      modelo: "C3 AIRCROSS T200 FEEL PK MY24", valorMovil: 28240000.01,
      conceptos: [{ label: "ANTICIPO ALICUOTA (AL)", amount: 235356.87 }, { label: "DIFERIMIENTO COMERCIAL", amount: -70607.06 }],
      totalAPagar: 268551.23, tipoCambioUsd: 1000, tipoCambioSource: "api", totalUsd: 268.55,
    };
    expect(autoCouponDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("autoSummaryDtoSchema", () => {
  it("valida el resumen del plan", () => {
    const dto = {
      grupo: "3684", orden: "97", plan: "K", modelo: "C3 AIRCROSS",
      cuotasPagadas: 4, cuotasTotales: 120, porcentajeAvance: 0.0333, totalPagado: 1428724.71,
      valorActualAuto: 41580000, totalPagadoUsd: 1000, ultimaCuota: 22, fechaUltimoVencimiento: "2026-07-10",
    };
    expect(autoSummaryDtoSchema.parse(dto)).toEqual(dto);
  });
});

import { oficialRateDtoSchema, monthlyUsdStatSchema } from "./dtos.js";

describe("oficialRateDtoSchema", () => {
  it("valida la cotización oficial y acepta rate null", () => {
    expect(oficialRateDtoSchema.parse({ date: "2026-07-20", rate: 1000, source: "oficial" }))
      .toEqual({ date: "2026-07-20", rate: 1000, source: "oficial" });
    expect(oficialRateDtoSchema.parse({ date: "2026-07-20", rate: null, source: "oficial" }).rate).toBeNull();
  });
});

describe("monthlyUsdStatSchema", () => {
  it("valida un punto mensual en USD y acepta rate/totalUsd null", () => {
    const dto = { month: "2026-05", totalArs: 2000, rate: 1000, totalUsd: 2 };
    expect(monthlyUsdStatSchema.parse(dto)).toEqual(dto);
    expect(monthlyUsdStatSchema.parse({ month: "2026-06", totalArs: 500, rate: null, totalUsd: null }).totalUsd).toBeNull();
  });
});

import { macroSeriesDtoSchema } from "./dtos.js";

describe("macroSeriesDtoSchema", () => {
  it("valida la serie macro mensual", () => {
    const dto = {
      desde: "2025-01",
      meses: [{ periodo: "2025-01", usdOficial: 1035.5, uva: 1250.3, tasa30: 29.1, inflacion: 2.2 }],
      hoy: { fecha: "2026-08-14", usdOficial: 1515, uva: 2075.56, tasa30: 20.04 },
    };
    expect(macroSeriesDtoSchema.parse(dto)).toEqual(dto);
  });

  it("acepta huecos como null en cualquier serie", () => {
    const dto = {
      desde: "2025-01",
      meses: [{ periodo: "2025-01", usdOficial: null, uva: null, tasa30: null, inflacion: null }],
      hoy: { fecha: "2026-08-14", usdOficial: null, uva: null, tasa30: null },
    };
    expect(macroSeriesDtoSchema.parse(dto).meses[0].usdOficial).toBeNull();
  });
});

import { macroRefreshDtoSchema } from "./dtos.js";

describe("macroRefreshDtoSchema", () => {
  it("valida el resumen de una actualización", () => {
    const dto = {
      series: { usdOficial: 232, usdMep: 230, uva: 232, tasa30: 221, rem12m: 21, inflacion: 19 },
      tipoCambio: {
        cupones: { updated: 12, skipped: 1 },
        auto: { updated: 8, skipped: 0 },
        sueldos: { updated: 6, skipped: 0 },
      },
      inversiones: { updated: 2, failed: 1 },
    };
    expect(macroRefreshDtoSchema.parse(dto)).toEqual(dto);
  });

  it("rechaza un resumen sin el detalle de tipo de cambio", () => {
    const dto = { series: { usdOficial: 232, uva: 232, tasa30: 221, rem12m: 21, inflacion: 19 } };
    expect(macroRefreshDtoSchema.safeParse(dto).success).toBe(false);
  });
});

import {
  budgetDtoSchema, budgetInputSchema, budgetPatchSchema, budgetSpendingDtoSchema, cashFlowDtoSchema,
  inboxRuleResultDtoSchema, instrumentPriceQuerySchema, installmentPurchaseDtoSchema, isoDateSchema, mailSourceStatusDtoSchema, mailNoticeDtoSchema, mailSyncRunDtoSchema, meDtoSchema,
  MANUAL_ASSET_TYPE_LABELS, manualAssetCreateSchema, manualAssetTypeSchema, manualAssetUpdateSchema,
  manualSubscriptionInputSchema, netWorthDtoSchema,
  INVESTMENT_CLASS_LABELS, investmentMovementCreateSchema, investmentsDtoSchema,
  statementReviewDtoSchema, statementReviewKeysDtoSchema, statementReviewPatchSchema, subscriptionCadenceInputSchema,
  subscriptionsReportDtoSchema, uncategorizedInboxDtoSchema,
} from "./dtos.js";

const cashFlowMonth = {
  mes: "2026-09", estado: "completo", ingreso: 1100000, conSac: false, tarjetas: 578000,
  hipoteca: 300000, auto: 150000, servicios: 0, suscripciones: 0, egresos: 1028000, margen: 72000, tasaAhorro: 0.0655,
  faltantes: [], estimados: [],
};

describe("cashFlowDtoSchema", () => {
  it("valida un mes completo y uno proyectado", () => {
    const dto = {
      mesActual: "2026-10",
      meses: [
        cashFlowMonth,
        { ...cashFlowMonth, mes: "2026-11", estado: "proyectado", tarjetas: 60000, egresos: 510000,
          margen: 590000, tasaAhorro: 0.536, estimados: ["Sueldo (último neto)", "ICBC (solo cuotas)"] },
      ],
    };
    expect(cashFlowDtoSchema.parse(dto)).toEqual(dto);
  });

  it("acepta un mes incompleto sin ingreso ni margen", () => {
    const dto = { mesActual: "2026-10", meses: [{ ...cashFlowMonth, estado: "incompleto", ingreso: null,
      margen: null, tasaAhorro: null, faltantes: ["Recibo de sueldo"] }] };
    expect(cashFlowDtoSchema.parse(dto).meses[0].ingreso).toBeNull();
  });

  it("rechaza un estado desconocido", () => {
    const dto = { mesActual: "2026-10", meses: [{ ...cashFlowMonth, estado: "cerrado" }] };
    expect(cashFlowDtoSchema.safeParse(dto).success).toBe(false);
  });
});

const subscription = {
  key: "MUSICAPP", nombre: "MUSICAPP", busqueda: "MUSICAPP", categoria: "Suscripciones", cardLabel: "ICBC",
  issuer: "icbc", moneda: "ARS", montoActual: 5490, montoMensualArs: 5490,
  primerCobro: "2026-03-12", ultimoCobro: "2026-08-12", proximoCobro: "2026-09-12",
  cobros: 6, estado: "activa", oculta: false,
  aumento: { variacion: 0.1002, desde: "2026-03", montoAnterior: 4990 }, monedaAnterior: null,
  cadencia: "mensual",
};

describe("subscriptionsReportDtoSchema", () => {
  it("valida un reporte con una suscripción activa con aumento y una cortada", () => {
    const dto = {
      cotizacionOficial: 1465, totalMensualArs: 5490, totalMensualUsd: 0, totalAnualArs: 65880,
      items: [
        subscription,
        { ...subscription, key: "STREAMFLIX COM", nombre: "STREAMFLIX.COM", busqueda: "STREAMFLIX", moneda: "USD",
          montoActual: 12.99, montoMensualArs: null, estado: "cortada", aumento: null, monedaAnterior: "ARS" },
      ],
    };
    expect(subscriptionsReportDtoSchema.parse(dto)).toEqual(dto);
  });

  it("rechaza una suscripción sin cobros", () => {
    const dto = { cotizacionOficial: null, totalMensualArs: 0, totalMensualUsd: 0, totalAnualArs: 0,
      items: [{ ...subscription, cobros: 0 }] };
    expect(subscriptionsReportDtoSchema.safeParse(dto).success).toBe(false);
  });

  it("valida las cadencias bimestral y anual y rechaza una desconocida o ausente", () => {
    const report = (item: object) => ({
      cotizacionOficial: null, totalMensualArs: 0, totalMensualUsd: 0, totalAnualArs: 0, items: [item],
    });
    expect(subscriptionsReportDtoSchema.parse(report({ ...subscription, cadencia: "bimestral" })).items[0].cadencia).toBe("bimestral");
    expect(subscriptionsReportDtoSchema.parse(report({ ...subscription, cadencia: "anual" })).items[0].cadencia).toBe("anual");
    expect(subscriptionsReportDtoSchema.safeParse(report({ ...subscription, cadencia: "semanal" })).success).toBe(false);
    expect(subscriptionsReportDtoSchema.safeParse(report({ ...subscription, cadencia: undefined })).success).toBe(false);
  });
});

describe("subscriptionCadenceInputSchema", () => {
  it.each(["mensual", "bimestral", "anual"])("acepta la cadencia %s", (cadencia) => {
    expect(subscriptionCadenceInputSchema.parse({ cadencia })).toEqual({ cadencia });
  });

  it.each([
    ["sin cadencia", {}],
    ["con una cadencia desconocida", { cadencia: "semanal" }],
  ])("rechaza un body %s", (_label, body) => {
    expect(subscriptionCadenceInputSchema.safeParse(body).success).toBe(false);
  });
});

describe("manualSubscriptionInputSchema", () => {
  it("recorta el id del movimiento", () => {
    expect(manualSubscriptionInputSchema.parse({ transactionId: "  64b7f0c2a1b2c3d4e5f60718  " }))
      .toEqual({ transactionId: "64b7f0c2a1b2c3d4e5f60718" });
  });

  it.each([
    ["sin movimiento", {}],
    ["con el movimiento en blanco", { transactionId: "   " }],
    ["con un movimiento que no es texto", { transactionId: 42 }],
  ])("rechaza un body %s", (_label, body) => {
    expect(manualSubscriptionInputSchema.safeParse(body).success).toBe(false);
  });
});

const reviewStatement = {
  id: "s3", issuer: "visa_signature", cardLabel: "Visa Signature ****1234", last4: "1234",
  closingDate: "2026-09-25", dueDate: "2026-10-06",
  totals: {
    totalConsumos: { ars: 1000, usd: 0 }, saldoActual: { ars: 1000, usd: 45 },
    pagoMinimo: { ars: 100, usd: 0 }, saldoAnterior: { ars: 0, usd: 0 },
  },
  sourceFileName: "visa.pdf", needsReview: false, reconciliation: { ok: true, entries: [] },
  transactionCount: 2, uploadedAt: "2026-09-26T12:00:00.000Z",
};

const reviewTransaction = {
  id: "t31", statementId: "s3", issuer: "visa_signature", cardLabel: "Visa Signature ****1234",
  date: "2026-09-12", descriptionRaw: "COMERCIO UNO", merchant: "COMERCIO UNO", category: "Comida",
  categorySource: "rule", amount: 2500, currency: "ARS", direction: "debit", type: "purchase",
  isInstallment: false, installmentCurrent: null, installmentTotal: null, comprobante: null,
};

describe("statementReviewDtoSchema", () => {
  it("valida una revisión con un hallazgo de movimiento y uno de categoría", () => {
    const dto = {
      statement: reviewStatement, previousStatements: 9, historyStatements: 6, skippedChecks: [],
      findings: [
        { kind: "transaction", key: "tx:t31", transaction: reviewTransaction, reasons: ["duplicado"],
          duplicateOf: { transactionId: "t30", date: "2026-09-11", sameStatement: true }, usualUsd: null },
        { kind: "category", key: "cat:Supermercado", category: "Supermercado", total: 450000, average: 250000, ratio: 1.8 },
      ],
      reviewedKeys: ["tx:t31"],
    };
    expect(statementReviewDtoSchema.parse(dto)).toEqual(dto);
  });

  it("rechaza un hallazgo de movimiento sin motivos", () => {
    const dto = {
      statement: reviewStatement, previousStatements: 0, historyStatements: 0, skippedChecks: ["usd", "nuevo", "categoria"],
      findings: [{ kind: "transaction", key: "tx:t31", transaction: reviewTransaction, reasons: [], duplicateOf: null, usualUsd: null }],
      reviewedKeys: [],
    };
    expect(statementReviewDtoSchema.safeParse(dto).success).toBe(false);
  });
});

describe("statementReviewPatchSchema", () => {
  it("acepta tildar varias claves", () => {
    expect(statementReviewPatchSchema.parse({ keys: ["tx:a", "cat:Comida"], reviewed: true }).keys).toHaveLength(2);
  });

  it("rechaza keys vacío y claves vacías", () => {
    expect(statementReviewPatchSchema.safeParse({ keys: [], reviewed: true }).success).toBe(false);
    expect(statementReviewPatchSchema.safeParse({ keys: [""], reviewed: false }).success).toBe(false);
    expect(statementReviewPatchSchema.safeParse({ keys: ["tx:a"] }).success).toBe(false);
  });

  it("la respuesta lleva las claves tildadas", () => {
    expect(statementReviewKeysDtoSchema.parse({ reviewedKeys: ["tx:a"] })).toEqual({ reviewedKeys: ["tx:a"] });
  });
});

describe("installmentPurchaseDtoSchema", () => {
  it("valida una compra en 4 cuotas", () => {
    const dto = {
      id: "ICBC|2026-05-04|MERCADOLIBRE|4|1", cardLabel: "ICBC", merchant: "MERCADOLIBRE", category: "Compras",
      purchaseDate: "2026-05-04", installmentTotal: 4,
      installments: [
        { number: 1, amount: 1500, paymentDate: "2026-06-14" },
        { number: 2, amount: 1500, paymentDate: "2026-07-14" },
        { number: 3, amount: 1500, paymentDate: "2026-08-14" },
        { number: 4, amount: 1500, paymentDate: "2026-09-14" },
      ],
    };
    expect(installmentPurchaseDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("isoDateSchema", () => {
  it("acepta fechas de calendario y rechaza las inexistentes o mal formadas", () => {
    expect(isoDateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(isoDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(isoDateSchema.safeParse("2026-1-5").success).toBe(false);
  });
});

describe("manualAssetCreateSchema", () => {
  const valid = { nombre: "  Ahorros  ", tipo: "ahorro", moneda: "USD", valuacion: { fecha: "2026-10-01", monto: 5000 } };

  it("acepta un activo válido y recorta el nombre", () => {
    expect(manualAssetCreateSchema.parse(valid).nombre).toBe("Ahorros");
  });

  it("rechaza fecha inválida, monto negativo y claves extra", () => {
    expect(manualAssetCreateSchema.safeParse({ ...valid, valuacion: { fecha: "2026-02-30", monto: 1 } }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ ...valid, valuacion: { fecha: "2026-10-01", monto: -1 } }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ ...valid, extra: true }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ ...valid, nombre: "   " }).success).toBe(false);
  });

  it("tiene una etiqueta por cada tipo de activo", () => {
    expect(Object.keys(MANUAL_ASSET_TYPE_LABELS).sort()).toEqual([...manualAssetTypeSchema.options].sort());
    expect(MANUAL_ASSET_TYPE_LABELS.plazo_fijo).toBe("Plazo fijo");
  });
});

describe("manualAssetCreateSchema con inversiones", () => {
  const inversion = { nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", valuacion: { fecha: "2026-01-01", monto: 2000 } };

  it("una inversión exige clase y los demás tipos no la aceptan", () => {
    expect(manualAssetCreateSchema.safeParse(inversion).success).toBe(true);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, clase: undefined }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, tipo: "ahorro" }).success).toBe(false);
  });

  it("aporteInicial solo con inversión y monto positivo", () => {
    expect(manualAssetCreateSchema.safeParse({ ...inversion, aporteInicial: true }).success).toBe(true);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, aporteInicial: true, valuacion: { fecha: "2026-01-01", monto: 0 } }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ nombre: "Caja", tipo: "ahorro", moneda: "ARS", aporteInicial: true, valuacion: { fecha: "2026-01-01", monto: 1 } }).success).toBe(false);
  });
});

describe("manualAssetCreateSchema con instrumento", () => {
  const base = { nombre: "Broker", tipo: "inversion", moneda: "ARS", clase: "acciones", valuacion: { fecha: "2026-01-01", monto: 0 } };

  it("el alta con instrumento exige inversión y una fuente de su clase", () => {
    const parsed = manualAssetCreateSchema.parse({ ...base, instrumento: { ticker: "ggal", fuente: "cedears", cantidad: 3 } });
    expect(parsed.instrumento?.ticker).toBe("GGAL");
    const wrongSource = manualAssetCreateSchema.safeParse({ ...base, clase: "bonos", instrumento: { ticker: "AL30", fuente: "acciones", cantidad: 3 } });
    expect(wrongSource.success).toBe(false);
    expect(wrongSource.error?.issues.some((issue) => issue.path[0] === "instrumento")).toBe(true);
    expect(manualAssetCreateSchema.safeParse({ ...base, tipo: "ahorro", clase: undefined, instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 3 } }).success).toBe(false);
  });
});

describe("investmentMovementCreateSchema con cantidad", () => {
  it("un movimiento acepta cantidad positiva", () => {
    const movement = { fecha: "2026-06-10", tipo: "aporte", monto: 500 };
    expect(investmentMovementCreateSchema.safeParse({ ...movement, cantidad: 0 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ ...movement, cantidad: 0.5 }).success).toBe(true);
  });
});

describe("investmentMovementCreateSchema", () => {
  it("pide monto positivo, fecha válida y nada extra", () => {
    expect(investmentMovementCreateSchema.parse({ fecha: "2026-06-10", tipo: "aporte", monto: 500, valor: 3500 }).valor).toBe(3500);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "aporte", monto: 0 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-02-30", tipo: "retiro", monto: 1 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "compra", monto: 1 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "aporte", monto: 1, extra: 1 }).success).toBe(false);
  });
});

describe("investmentsDtoSchema", () => {
  const money = { ars: 1, usd: 1 };
  const bridge = {
    inicio: money, inicioFecha: "2026-01-01", aportes: money, retiros: money, aporteNeto: money, hoy: money,
    hoyFecha: "2026-11-30", ganancia: money, rendimiento: { ars: 0.2, usd: null }, sinValuar: money,
    aportesPorMes: [{ mes: "2026-06", ars: 1 }], avisos: ["aportes_sin_valor"],
  };

  it("acepta el puente por clase con los activos", () => {
    const dto = {
      desde: "2026-01-01", hasta: "2026-12-01", mep: { fecha: "2026-11-28", valor: 1650 }, total: bridge,
      clases: [{ ...bridge, clase: null, activoIds: ["a"], alertas: [] }],
      activos: [{ id: "a", nombre: "Vieja", tipo: "inversion", moneda: "ARS", clase: null, movimientos: [], valuaciones: [], instrumento: null }],
    };
    expect(investmentsDtoSchema.safeParse(dto).success).toBe(true);
    expect(investmentsDtoSchema.safeParse({ ...dto, total: { ...bridge, avisos: ["otro"] } }).success).toBe(false);
  });
});

it("las etiquetas de clase cubren todas las clases", () => {
  expect(INVESTMENT_CLASS_LABELS).toEqual({ bonos: "Bonos", acciones: "Acciones", cripto: "Cripto" });
});

describe("manualAssetUpdateSchema", () => {
  it("acepta cambios parciales y rechaza la moneda", () => {
    expect(manualAssetUpdateSchema.parse({ nombre: "Cuenta sueldo" })).toEqual({ nombre: "Cuenta sueldo" });
    expect(manualAssetUpdateSchema.parse({})).toEqual({});
    expect(manualAssetUpdateSchema.safeParse({ moneda: "USD" }).success).toBe(false);
  });

  it("acepta una clase válida", () => {
    expect(manualAssetUpdateSchema.parse({ clase: "bonos" })).toEqual({ clase: "bonos" });
    expect(manualAssetUpdateSchema.safeParse({ clase: "fci" }).success).toBe(false);
  });
});

describe("netWorthDtoSchema", () => {
  it("valida la foto con su evolución", () => {
    const totales = { activosArs: 17500000, pasivosArs: 10068000, netoArs: 7432000, activosUsd: 17500, pasivosUsd: 10068, netoUsd: 7432 };
    const dto = {
      fecha: "2026-10-03", usdOficial: 1000, usdOficialFecha: "2026-10-02", uva: 2000, uvaFecha: "2026-10-03",
      totales,
      items: [
        { id: "auto", lado: "activo", fuente: "auto", label: "Auto", detalle: "MODELO X · valor móvil de la cuota 30",
          fecha: "2026-09-18", moneda: "ARS", montoOriginal: 12000000, ars: 12000000, usd: 12000, assetId: null },
        { id: "a1", lado: "activo", fuente: "manual", label: "Ahorros", detalle: "Ahorros",
          fecha: "2026-10-01", moneda: "USD", montoOriginal: 5000, ars: 5000000, usd: 5000, assetId: "a1" },
      ],
      evolucion: [{ periodo: "2026-10", ...totales }],
      activosManuales: [{ id: "a1", nombre: "Ahorros", tipo: "ahorro", moneda: "USD", clase: null, movimientos: [], valuaciones: [{ fecha: "2026-10-01", monto: 5000 }], instrumento: null }],
    };
    expect(netWorthDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("budget schemas", () => {
  it("validan un tope, su alta y el gasto por mes y categoría", () => {
    const budget = { id: "b1", category: "Comida", topeArs: 300000, ajustaInflacion: true, periodoBase: "2026-08" };
    expect(budgetDtoSchema.parse(budget)).toEqual(budget);
    expect(budgetInputSchema.parse({ category: " Comida ", topeArs: 300000 })).toEqual({
      category: "Comida", topeArs: 300000, ajustaInflacion: false,
    });
    const spending = { ultimoMesCerrado: "2026-09", gastos: [{ month: "2026-09", category: "Comida", total: 250000, count: 12 }] };
    expect(budgetSpendingDtoSchema.parse(spending)).toEqual(spending);
  });

  it("rechazan un tope no positivo y un patch vacío", () => {
    expect(budgetInputSchema.safeParse({ category: "Comida", topeArs: 0 }).success).toBe(false);
    expect(budgetInputSchema.safeParse({ category: "  ", topeArs: 10 }).success).toBe(false);
    expect(budgetPatchSchema.safeParse({}).success).toBe(false);
    expect(budgetPatchSchema.safeParse({ topeArs: -1 }).success).toBe(false);
    expect(budgetPatchSchema.safeParse({ ajustaInflacion: true }).success).toBe(true);
  });
});

describe("uncategorizedInboxDtoSchema", () => {
  it("valida la bandeja y el resultado de crear una regla", () => {
    const inbox = {
      pendingCount: 8, usdRate: 1415,
      groups: [{ pattern: "STEAMGAMES.COM", merchants: ["STEAMGAMES.COM 4259522985"], count: 2, totalArs: 0,
        totalUsd: 19.98, equivalentArs: 28271.7, lastDate: "2026-09-14" }],
    };
    expect(uncategorizedInboxDtoSchema.parse(inbox)).toEqual(inbox);
    const result = {
      rule: { id: "r1", priority: 100, matchType: "contains", pattern: "PANADERIA", category: "Comida", source: "user", enabled: true },
      categorized: 6,
    };
    expect(inboxRuleResultDtoSchema.parse(result)).toEqual(result);
  });
});

describe("mailSourceStatusDtoSchema", () => {
  it("valida un status habilitado con la última corrida", () => {
    const dto = {
      source: "icloud", enabled: true, missing: [], scope: "INBOX · desde el 01/09/2026",
      schedule: "todos los días a las 21 h, del 25 al 5",
      lastRun: {
        source: "icloud", trigger: "job", startedAt: "2026-10-03T14:05:00.000Z", finishedAt: "2026-10-03T14:05:09.000Z",
        status: "ok", error: null, messagesChecked: 2, hasMore: false,
        items: [
          { id: "g1", fileName: "resumen-sintetico.pdf", receivedAt: "2026-09-28T10:00:00.000Z", outcome: "imported",
            kind: "statement", documentId: "s1", detail: "Visa Signature ****1234 · 42 movimientos" },
          { id: "g2", fileName: "factura.pdf", receivedAt: "2026-09-27T10:00:00.000Z", outcome: "skipped",
            kind: null, documentId: null, detail: "Formato de resumen no reconocido" },
        ],
      },
    };
    expect(mailSourceStatusDtoSchema.parse(dto)).toEqual(dto);
  });

  it("valida un status deshabilitado", () => {
    const dto = {
      source: "gmail", enabled: false, missing: ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"],
      scope: null, schedule: null, lastRun: null,
    };
    expect(mailSourceStatusDtoSchema.parse(dto)).toEqual(dto);
  });
});

describe("mailSyncRunDtoSchema", () => {
  const run = {
    source: "icloud", trigger: "job", startedAt: "2026-10-05T12:00:00.000Z", finishedAt: "2026-10-05T12:00:09.000Z",
    status: "ok", error: null, messagesChecked: 0, hasMore: false, items: [],
  };

  it("acepta las dos fuentes y rechaza otra", () => {
    expect(mailSyncRunDtoSchema.parse(run).source).toBe("icloud");
    expect(mailSyncRunDtoSchema.parse({ ...run, source: "gmail" }).source).toBe("gmail");
    expect(() => mailSyncRunDtoSchema.parse({ ...run, source: "yahoo" })).toThrow();
  });
});

import {
  MESES_SERVICIO, fixedServiceCreateSchema, fixedServiceDtoSchema, fixedServiceUpdateSchema, isActiveFixedService, isoMonthSchema,
} from "./dtos.js";

describe("isoMonthSchema", () => {
  it("acepta un mes YYYY-MM", () => {
    expect(isoMonthSchema.safeParse("2026-10").success).toBe(true);
  });

  it.each(["2026-13", "2026-00", "2026-1", "2026-10-01", ""])("rechaza %s", (mes) => {
    expect(isoMonthSchema.safeParse(mes).success).toBe(false);
  });
});

describe("schemas de servicios", () => {
  const servicio = {
    id: "f1", nombre: "Luz", monto: 30000, cadencia: "mensual", desde: "2026-10", hasta: null, montoDesde: "2026-10",
  };

  it("valida un servicio", () => {
    expect(fixedServiceDtoSchema.parse(servicio)).toEqual(servicio);
  });

  it("el bimestral se paga cada 2 meses y el anual cada 12", () => {
    expect(MESES_SERVICIO).toEqual({ mensual: 1, bimestral: 2, anual: 12 });
  });

  it("el alta acepta un servicio anual", () => {
    expect(fixedServiceCreateSchema.parse({ nombre: "ABL", monto: 120000, cadencia: "anual", desde: "2027-01" }))
      .toEqual({ nombre: "ABL", monto: 120000, cadencia: "anual", desde: "2027-01" });
  });

  it("un servicio está activo sin hasta o con hasta desde el mes dado", () => {
    expect(isActiveFixedService({ hasta: null }, "2026-10")).toBe(true);
    expect(isActiveFixedService({ hasta: "2026-10" }, "2026-10")).toBe(true);
    expect(isActiveFixedService({ hasta: "2026-09" }, "2026-10")).toBe(false);
  });

  it("el alta recorta el nombre y acepta cadencia y desde", () => {
    expect(fixedServiceCreateSchema.parse({ nombre: "  Gas ", monto: 12000, cadencia: "bimestral", desde: "2026-11" }))
      .toEqual({ nombre: "Gas", monto: 12000, cadencia: "bimestral", desde: "2026-11" });
  });

  it.each([
    ["sin nombre", { nombre: " ", monto: 100 }],
    ["con monto 0", { nombre: "Gas", monto: 0 }],
    ["con un mes inválido", { nombre: "Gas", monto: 100, desde: "2026-13" }],
    ["con hasta", { nombre: "Gas", monto: 100, hasta: "2026-12" }],
    ["con montoDesde", { nombre: "Gas", monto: 100, montoDesde: "2026-01" }],
    ["con una cadencia trimestral", { nombre: "Gas", monto: 100, cadencia: "trimestral" }],
  ])("el alta rechaza un servicio %s", (_label, body) => {
    expect(fixedServiceCreateSchema.safeParse(body).success).toBe(false);
  });

  it("la edición acepta hasta en null y rechaza montoDesde", () => {
    expect(fixedServiceUpdateSchema.parse({ hasta: null })).toEqual({ hasta: null });
    expect(fixedServiceUpdateSchema.parse({ hasta: "2026-12", monto: 15000 })).toEqual({ hasta: "2026-12", monto: 15000 });
    expect(fixedServiceUpdateSchema.safeParse({ montoDesde: "2026-01" }).success).toBe(false);
  });
});

describe("meDtoSchema", () => {
  it("valida al usuario logueado", () => {
    const dto = { email: "owner@test.dev", name: "Owner", isOwner: true };
    expect(meDtoSchema.parse(dto)).toEqual(dto);
  });

  it("rechaza un objeto sin mail", () => {
    expect(meDtoSchema.safeParse({ name: "Owner", isOwner: true }).success).toBe(false);
  });
});

describe("mailNoticeDtoSchema", () => {
  it("valida el aviso", () => {
    expect(mailNoticeDtoSchema.parse({ pending: true })).toEqual({ pending: true });
    expect(mailNoticeDtoSchema.safeParse({}).success).toBe(false);
  });
});

import { cardServiceDtoSchema, cardServiceInputSchema } from "./dtos.js";

describe("cardServiceDtoSchema", () => {
  const gasco = {
    key: "GASCO", nombre: "GASCO", issuer: "visa_signature", cardLabel: "Visa", ultimoMonto: 20000, ultimoCargo: "2026-09-20",
  };

  it("acepta un servicio de tarjeta", () => {
    expect(cardServiceDtoSchema.parse(gasco)).toEqual(gasco);
  });

  it("rechaza un emisor desconocido", () => {
    expect(cardServiceDtoSchema.safeParse({ ...gasco, issuer: "otra" }).success).toBe(false);
  });
});

describe("cardServiceInputSchema", () => {
  it("pide solo el movimiento", () => {
    expect(cardServiceInputSchema.parse({ transactionId: "abc" })).toEqual({ transactionId: "abc" });
    expect(cardServiceInputSchema.safeParse({ transactionId: "abc", key: "GASCO" }).success).toBe(false);
  });
});

describe("contratos de Trading", () => {
  const peor = { id: "t3", fecha: "2026-06-09", moneda: "SOL", lado: "long", estado: "liquidado", resultado: -300 };
  const dto = {
    desde: "2026-01-01", hasta: "2026-12-31", anios: ["2026"], movimientos: 19,
    inicio: 0, pusiste: 1500, sacaste: 1435, queda: 0, resultado: -65,
    componentes: { copy: 200, ganados: 50, perdidos: -20, liquidaciones: -300, comisiones: -4, funding: -1, regalos: 10 },
    trades: {
      total: 3, ganados: 1, perdidos: 1, liquidados: 1, gananciaPromedio: 50, perdidaPromedio: -160, peor,
      lista: [peor],
    },
    porMoneda: [{ moneda: "SOL", trades: 1, ganados: 0, resultadoTrades: -300, costos: 0, total: -300 }],
    avisos: { desconocidos: 0 },
  };

  it("acepta el resumen del escenario base", () => {
    expect(tradingDtoSchema.parse(dto)).toEqual(dto);
  });

  it("acepta un período sin trades", () => {
    const vacio = { ...dto, trades: { ...dto.trades, total: 0, gananciaPromedio: null, perdidaPromedio: null, peor: null, lista: [] } };
    expect(tradingDtoSchema.safeParse(vacio).success).toBe(true);
  });

  it("rechaza un estado de trade desconocido", () => {
    const invalido = { ...dto, trades: { ...dto.trades, peor: { ...peor, estado: "empatado" } } };
    expect(tradingDtoSchema.safeParse(invalido).success).toBe(false);
  });

  it("acepta el resultado de importar trading", () => {
    const result = {
      kind: "trading", status: "imported", nuevos: 25, repetidos: 0, ignorados: 2,
      cuentas: ["fund", "perp_usdt"], desde: "2026-02-01", hasta: "2026-06-12",
    };
    expect(importResultUnionSchema.parse(result)).toEqual(result);
  });

  it("suma trading a los tipos de archivo importado", () => {
    expect(importedFileKindSchema.options).toEqual(["statement", "coupon", "auto", "payslip", "trading"]);
  });
});

describe("tradingFlowsDtoSchema", () => {
  it("acepta el neto en pesos de cada mes", () => {
    const dto = { porMes: [{ mes: "2026-02", ars: 1_000_000 }, { mes: "2026-04", ars: -1_440_000 }] };
    expect(tradingFlowsDtoSchema.parse(dto)).toEqual(dto);
  });

  it("rechaza un mes sin monto", () => {
    expect(tradingFlowsDtoSchema.safeParse({ porMes: [{ mes: "2026-02" }] }).success).toBe(false);
  });
});

describe("instrumentPriceQuerySchema", () => {
  const query = { fuente: "bonos", ticker: "al30", fecha: "2026-12-02", moneda: "USD" };

  it("normaliza el ticker a mayúsculas", () => {
    expect(instrumentPriceQuerySchema.parse(query)).toEqual({ ...query, ticker: "AL30" });
  });

  it("rechaza ticker con caracteres de ruta, fuente, fecha o moneda inválidos", () => {
    for (const bad of [{ ticker: "AL/30" }, { fuente: "otra" }, { fecha: "2026-02-30" }, { moneda: "EUR" }]) {
      expect(instrumentPriceQuerySchema.safeParse({ ...query, ...bad }).success).toBe(false);
    }
  });
});
