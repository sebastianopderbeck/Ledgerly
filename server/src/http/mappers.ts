import type {
  AssetInstrumentDTO, AutoCouponDTO, BudgetDTO, CategoryRuleDTO, FixedServiceCadencia, FixedServiceDTO, ImportedFileDTO, InflationRateDTO, InvestmentMovementDTO, ManualAssetDTO, MortgageCouponDTO, PayslipDTO, StatementDTO, TransactionDTO,
} from "@ledgerly/shared";
import type {
  AutoCouponDoc, BudgetDoc, CategoryRuleDoc, FixedServiceDoc, InflationRateDoc, ManualAssetDoc, MortgageCouponDoc, PayslipDoc, StatementDoc, TradingImportDoc, TransactionDoc,
} from "../db/models.js";
import type { HydratedDocument } from "mongoose";

const isoDate = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

export function toTransactionDTO(doc: HydratedDocument<TransactionDoc>): TransactionDTO {
  return {
    id: doc._id.toString(),
    statementId: doc.statementId.toString(),
    issuer: doc.issuer as TransactionDTO["issuer"],
    cardLabel: doc.cardLabel,
    date: doc.date.toISOString().slice(0, 10),
    descriptionRaw: doc.descriptionRaw,
    merchant: doc.merchant,
    category: doc.category,
    categorySource: doc.categorySource as TransactionDTO["categorySource"],
    amount: doc.amount,
    currency: doc.currency as TransactionDTO["currency"],
    direction: doc.direction as TransactionDTO["direction"],
    type: doc.type as TransactionDTO["type"],
    isInstallment: doc.isInstallment,
    installmentCurrent: doc.installmentCurrent ?? null,
    installmentTotal: doc.installmentTotal ?? null,
    comprobante: doc.comprobante ?? null,
  };
}

export function toStatementDTO(doc: HydratedDocument<StatementDoc>, transactionCount: number): StatementDTO {
  return {
    id: doc._id.toString(),
    issuer: doc.issuer as StatementDTO["issuer"],
    cardLabel: doc.cardLabel,
    last4: doc.last4 ?? null,
    closingDate: isoDate(doc.closingDate ?? null),
    dueDate: isoDate(doc.dueDate ?? null),
    totals: doc.totals as StatementDTO["totals"],
    sourceFileName: doc.sourceFileName,
    needsReview: doc.needsReview,
    reconciliation: doc.reconciliation as StatementDTO["reconciliation"],
    transactionCount,
    uploadedAt: (doc as unknown as { uploadedAt: Date }).uploadedAt.toISOString(),
  };
}

export function toCategoryRuleDTO(doc: HydratedDocument<CategoryRuleDoc>): CategoryRuleDTO {
  return {
    id: doc._id.toString(),
    priority: doc.priority,
    matchType: doc.matchType as CategoryRuleDTO["matchType"],
    pattern: doc.pattern,
    category: doc.category,
    source: doc.source as CategoryRuleDTO["source"],
    enabled: doc.enabled,
  };
}

export function toMortgageCouponDTO(doc: HydratedDocument<MortgageCouponDoc>): MortgageCouponDTO {
  return {
    id: doc._id.toString(),
    prestamoNro: doc.prestamoNro,
    cuotaNro: doc.cuotaNro,
    fechaDebito: doc.fechaDebito.toISOString().slice(0, 10),
    capital: doc.capital,
    intereses: doc.intereses,
    seguroIncendio: doc.seguroIncendio,
    totalDebitado: doc.totalDebitado,
    cuotaPuraUva: doc.cuotaPuraUva,
    cotizacionUva: doc.cotizacionUva,
    capitalUva: doc.capital / doc.cotizacionUva,
    interesUva: doc.intereses / doc.cotizacionUva,
    tea: doc.tea,
    tna: doc.tna,
    cft: doc.cft,
    tipoCambioUsd: doc.tipoCambioUsd ?? null,
    tipoCambioSource: (doc.tipoCambioSource ?? null) as MortgageCouponDTO["tipoCambioSource"],
    totalUsd: doc.tipoCambioUsd ? doc.totalDebitado / doc.tipoCambioUsd : null,
  };
}

export function toAutoCouponDTO(doc: HydratedDocument<AutoCouponDoc>): AutoCouponDTO {
  return {
    id: doc._id.toString(),
    grupo: doc.grupo,
    orden: doc.orden,
    cuotaNro: doc.cuotaNro,
    plan: doc.plan,
    fechaEmision: doc.fechaEmision.toISOString().slice(0, 10),
    fechaVencimiento: doc.fechaVencimiento.toISOString().slice(0, 10),
    comprobante: doc.comprobante,
    modelo: doc.modelo,
    valorMovil: doc.valorMovil,
    conceptos: doc.conceptos.map((c) => ({ label: c.label, amount: c.amount })),
    totalAPagar: doc.totalAPagar,
    tipoCambioUsd: doc.tipoCambioUsd ?? null,
    tipoCambioSource: (doc.tipoCambioSource ?? null) as AutoCouponDTO["tipoCambioSource"],
    totalUsd: doc.tipoCambioUsd ? doc.totalAPagar / doc.tipoCambioUsd : null,
  };
}

export function toPayslipDTO(doc: HydratedDocument<PayslipDoc>): PayslipDTO {
  return {
    id: doc._id.toString(),
    periodo: doc.periodo,
    tipo: doc.tipo as PayslipDTO["tipo"],
    fechaPago: doc.fechaPago.toISOString().slice(0, 10),
    cuil: doc.cuil,
    conceptos: doc.conceptos.map((c) => ({ codigo: c.codigo, label: c.label, tipo: c.tipo as PayslipDTO["conceptos"][number]["tipo"], monto: c.monto })),
    remunerativo: doc.remunerativo,
    noRemunerativo: doc.noRemunerativo,
    descuentos: doc.descuentos,
    brutoTotal: doc.brutoTotal,
    neto: doc.neto,
    costoTotalEmpleador: doc.costoTotalEmpleador ?? null,
    tipoCambioUsd: doc.tipoCambioUsd ?? null,
    tipoCambioSource: (doc.tipoCambioSource ?? null) as PayslipDTO["tipoCambioSource"],
    netoUsd: doc.tipoCambioUsd ? doc.neto / doc.tipoCambioUsd : null,
  };
}

export function toInflationRateDTO(doc: HydratedDocument<InflationRateDoc>): InflationRateDTO {
  return { periodo: doc.periodo, variacionMensual: doc.variacionMensual };
}

const uploadedAtIso = (doc: object): string => (doc as { uploadedAt: Date }).uploadedAt.toISOString();

const movementsLabel = (count: number): string => `${count} ${count === 1 ? "movimiento" : "movimientos"}`;

export function statementToImportedFileDTO(doc: HydratedDocument<StatementDoc>, transactionCount: number): ImportedFileDTO {
  return {
    id: doc._id.toString(),
    kind: "statement",
    fileName: doc.sourceFileName,
    uploadedAt: uploadedAtIso(doc),
    documentDate: isoDate(doc.closingDate ?? null),
    description: `${doc.cardLabel} · ${movementsLabel(transactionCount)}`,
    needsReview: doc.needsReview,
  };
}

export function mortgageCouponToImportedFileDTO(doc: HydratedDocument<MortgageCouponDoc>): ImportedFileDTO {
  return {
    id: doc._id.toString(),
    kind: "coupon",
    fileName: doc.sourceFileName,
    uploadedAt: uploadedAtIso(doc),
    documentDate: isoDate(doc.fechaDebito),
    description: `Préstamo ${doc.prestamoNro} · cuota ${doc.cuotaNro}`,
    needsReview: false,
  };
}

export function autoCouponToImportedFileDTO(doc: HydratedDocument<AutoCouponDoc>): ImportedFileDTO {
  return {
    id: doc._id.toString(),
    kind: "auto",
    fileName: doc.sourceFileName,
    uploadedAt: uploadedAtIso(doc),
    documentDate: isoDate(doc.fechaVencimiento),
    description: `Grupo ${doc.grupo} · cuota ${doc.cuotaNro}`,
    needsReview: false,
  };
}

export function payslipToImportedFileDTO(doc: HydratedDocument<PayslipDoc>): ImportedFileDTO {
  return {
    id: doc._id.toString(),
    kind: "payslip",
    fileName: doc.sourceFileName,
    uploadedAt: uploadedAtIso(doc),
    documentDate: isoDate(doc.fechaPago),
    description: doc.tipo === "sac" ? `Período ${doc.periodo} · SAC` : `Período ${doc.periodo}`,
    needsReview: false,
  };
}

export function tradingImportToImportedFileDTO(doc: HydratedDocument<TradingImportDoc>): ImportedFileDTO {
  return {
    id: doc._id.toString(),
    kind: "trading",
    fileName: doc.fileName,
    uploadedAt: uploadedAtIso(doc),
    documentDate: doc.hasta,
    description: `${movementsLabel(doc.nuevos)}, ${doc.desde} a ${doc.hasta}`,
    needsReview: false,
  };
}

export function toManualAssetDTO(doc: HydratedDocument<ManualAssetDoc>): ManualAssetDTO {
  return {
    id: doc._id.toString(),
    nombre: doc.nombre,
    tipo: doc.tipo as ManualAssetDTO["tipo"],
    moneda: doc.moneda as ManualAssetDTO["moneda"],
    clase: (doc.clase ?? null) as ManualAssetDTO["clase"],
    valuaciones: doc.valuaciones.map((valuacion) => ({ fecha: valuacion.fecha, monto: valuacion.monto })),
    movimientos: (doc.movimientos ?? [])
      .map((movimiento) => ({
        id: movimiento._id.toString(),
        fecha: movimiento.fecha,
        tipo: movimiento.tipo as InvestmentMovementDTO["tipo"],
        monto: movimiento.monto,
        cantidad: movimiento.cantidad ?? null,
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
    instrumento: doc.instrumento
      ? {
          ticker: doc.instrumento.ticker,
          fuente: doc.instrumento.fuente as AssetInstrumentDTO["fuente"],
          cantidadInicial: doc.instrumento.cantidadInicial,
          desde: doc.instrumento.desde,
          ultimoPrecio: doc.instrumento.ultimoPrecio
            ? { fecha: doc.instrumento.ultimoPrecio.fecha, precio: doc.instrumento.ultimoPrecio.precio }
            : null,
          pendiente: doc.instrumento.pendiente,
        }
      : null,
  };
}

export function toFixedServiceDTO(doc: HydratedDocument<FixedServiceDoc>): FixedServiceDTO {
  return {
    id: doc._id.toString(),
    nombre: doc.nombre,
    monto: doc.monto,
    cadencia: doc.cadencia as FixedServiceCadencia,
    desde: doc.desde,
    hasta: doc.hasta ?? null,
    montoDesde: doc.montoDesde,
  };
}

export function toBudgetDTO(doc: HydratedDocument<BudgetDoc>): BudgetDTO {
  return {
    id: doc._id.toString(),
    category: doc.category,
    topeArs: doc.topeArs,
    ajustaInflacion: doc.ajustaInflacion,
    periodoBase: doc.periodoBase,
  };
}
