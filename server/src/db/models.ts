import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { userScoped } from "./userScoped.js";

const userIdPath = { type: Schema.Types.ObjectId, ref: "User", required: true as const, index: true };

const moneyPair = { ars: { type: Number, required: true }, usd: { type: Number, required: true } };

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    lastLoginAt: { type: Date, default: null },
    mailNoticeSeenAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const statementSchema = new Schema(
  {
    userId: userIdPath,
    issuer: { type: String, required: true, enum: ["visa_signature", "icbc"] },
    cardLabel: { type: String, required: true },
    last4: { type: String, default: null },
    closingDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    totals: {
      totalConsumos: moneyPair,
      saldoActual: moneyPair,
      pagoMinimo: moneyPair,
      saldoAnterior: moneyPair,
    },
    sourceFileName: { type: String, required: true },
    sourceHash: { type: String, required: true },
    pageCount: { type: Number, required: true },
    parserVersion: { type: String, required: true },
    needsReview: { type: Boolean, default: false },
    reconciliation: { type: Schema.Types.Mixed, required: true },
    reviewedKeys: { type: [String], default: [] },
  },
  { timestamps: { createdAt: "uploadedAt", updatedAt: false } },
);

const transactionSchema = new Schema({
  userId: userIdPath,
  statementId: { type: Schema.Types.ObjectId, ref: "Statement", required: true, index: true },
  issuer: { type: String, required: true },
  cardLabel: { type: String, required: true },
  date: { type: Date, required: true, index: true },
  descriptionRaw: { type: String, required: true },
  merchant: { type: String, required: true, index: true },
  category: { type: String, required: true, index: true },
  categorySource: { type: String, required: true, enum: ["rule", "manual"] },
  amount: { type: Number, required: true },
  currency: { type: String, required: true, enum: ["ARS", "USD"], index: true },
  direction: { type: String, required: true, enum: ["debit", "credit"] },
  type: { type: String, required: true, index: true },
  isInstallment: { type: Boolean, required: true },
  installmentCurrent: { type: Number, default: null },
  installmentTotal: { type: Number, default: null },
  comprobante: { type: String, default: null },
  fingerprint: { type: String, required: true },
});

const categoryRuleSchema = new Schema({
  userId: userIdPath,
  priority: { type: Number, required: true },
  matchType: { type: String, required: true, enum: ["contains", "regex"] },
  pattern: { type: String, required: true },
  category: { type: String, required: true },
  source: { type: String, required: true, enum: ["system", "user"] },
  enabled: { type: Boolean, default: true },
});

const mortgageCouponSchema = new Schema(
  {
    userId: userIdPath,
    prestamoNro: { type: String, required: true, index: true },
    cuotaNro: { type: Number, required: true },
    fechaDebito: { type: Date, required: true },
    capital: { type: Number, required: true },
    intereses: { type: Number, required: true },
    seguroIncendio: { type: Number, required: true },
    totalDebitado: { type: Number, required: true },
    cuotaPuraUva: { type: Number, required: true },
    cotizacionUva: { type: Number, required: true },
    tea: { type: Number, required: true },
    tna: { type: Number, required: true },
    cft: { type: Number, required: true },
    tipoCambioUsd: { type: Number, default: null },
    tipoCambioSource: { type: String, enum: ["api", "manual", null], default: null },
    sourceFileName: { type: String, required: true },
    sourceHash: { type: String, required: true },
  },
  { timestamps: { createdAt: "uploadedAt", updatedAt: false } },
);
mortgageCouponSchema.index({ userId: 1, prestamoNro: 1, cuotaNro: 1 }, { unique: true });

const autoCouponConceptSchema = new Schema(
  { label: { type: String, required: true }, amount: { type: Number, required: true } },
  { _id: false },
);

const autoCouponSchema = new Schema(
  {
    userId: userIdPath,
    grupo: { type: String, required: true, index: true },
    orden: { type: String, required: true },
    cuotaNro: { type: Number, required: true },
    plan: { type: String, required: true },
    fechaEmision: { type: Date, required: true },
    fechaVencimiento: { type: Date, required: true },
    comprobante: { type: String, required: true },
    modelo: { type: String, required: true },
    valorMovil: { type: Number, required: true },
    conceptos: { type: [autoCouponConceptSchema], default: [] },
    totalAPagar: { type: Number, required: true },
    tipoCambioUsd: { type: Number, default: null },
    tipoCambioSource: { type: String, enum: ["api", "manual", null], default: null },
    sourceFileName: { type: String, required: true },
    sourceHash: { type: String, required: true },
  },
  { timestamps: { createdAt: "uploadedAt", updatedAt: false } },
);
autoCouponSchema.index({ userId: 1, grupo: 1, orden: 1, cuotaNro: 1 }, { unique: true });

const payslipConceptoSchema = new Schema(
  {
    codigo: { type: String, required: true },
    label: { type: String, required: true },
    tipo: { type: String, required: true, enum: ["remunerativo", "no_remunerativo", "descuento"] },
    monto: { type: Number, required: true },
  },
  { _id: false },
);

const payslipSchema = new Schema(
  {
    userId: userIdPath,
    periodo: { type: String, required: true, index: true },
    tipo: { type: String, required: true, enum: ["mensual", "sac"], default: "mensual" },
    fechaPago: { type: Date, required: true },
    cuil: { type: String, required: true },
    conceptos: { type: [payslipConceptoSchema], default: [] },
    remunerativo: { type: Number, required: true },
    noRemunerativo: { type: Number, required: true },
    descuentos: { type: Number, required: true },
    brutoTotal: { type: Number, required: true },
    neto: { type: Number, required: true },
    costoTotalEmpleador: { type: Number, default: null },
    tipoCambioUsd: { type: Number, default: null },
    tipoCambioSource: { type: String, enum: ["api", "manual", null], default: null },
    sourceFileName: { type: String, required: true },
    sourceHash: { type: String, required: true },
  },
  { timestamps: { createdAt: "uploadedAt", updatedAt: false } },
);
payslipSchema.index({ userId: 1, cuil: 1, periodo: 1, tipo: 1 }, { unique: true });

const inflationRateSchema = new Schema({
  periodo: { type: String, required: true, unique: true, index: true },
  variacionMensual: { type: Number, required: true },
});

const macroSeriesSchema = new Schema({
  serie: { type: String, required: true, enum: ["usd_oficial", "usd_mep", "uva", "tasa30", "rem_12m"] },
  fecha: { type: String, required: true },
  valor: { type: Number, required: true },
});
macroSeriesSchema.index({ serie: 1, fecha: 1 }, { unique: true });

const instrumentCloseSchema = new Schema({
  fuente: { type: String, required: true, enum: ["bonos", "acciones", "cedears"] },
  ticker: { type: String, required: true },
  fecha: { type: String, required: true },
  cierre: { type: Number, required: true },
});
instrumentCloseSchema.index({ fuente: 1, ticker: 1, fecha: 1 }, { unique: true });

const hiddenSubscriptionSchema = new Schema(
  { userId: userIdPath, key: { type: String, required: true } },
  { timestamps: { createdAt: "hiddenAt", updatedAt: false } },
);

const markedChargeSchema = new Schema(
  {
    date: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, required: true, enum: ["ARS", "USD"] },
  },
  { _id: false },
);

const manualSubscriptionSchema = new Schema(
  {
    userId: userIdPath,
    key: { type: String, required: true },
    cobros: { type: [markedChargeSchema], default: [] },
  },
  { timestamps: { createdAt: "markedAt", updatedAt: false } },
);

const cardServiceSchema = new Schema(
  { userId: userIdPath, key: { type: String, required: true } },
  { timestamps: { createdAt: "markedAt", updatedAt: false } },
);

const subscriptionCadenceSchema = new Schema(
  {
    userId: userIdPath,
    key: { type: String, required: true },
    cadencia: { type: String, required: true, enum: ["bimestral", "anual"], default: "anual" },
  },
  { timestamps: { createdAt: "markedAt", updatedAt: false } },
);

const assetValuationSchema = new Schema(
  {
    fecha: { type: String, required: true },
    monto: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const investmentMovementSchema = new Schema({
  fecha: { type: String, required: true },
  tipo: { type: String, required: true, enum: ["aporte", "retiro"] },
  monto: { type: Number, required: true, min: 0 },
  cantidad: { type: Number, min: 0 },
});

const assetInstrumentSchema = new Schema(
  {
    ticker: { type: String, required: true },
    fuente: { type: String, required: true, enum: ["bonos", "acciones", "cedears", "cripto"] },
    cantidadInicial: { type: Number, required: true, min: 0 },
    desde: { type: String, required: true },
    ultimoPrecio: {
      type: new Schema({ fecha: { type: String, required: true }, precio: { type: Number, required: true } }, { _id: false }),
      default: null,
    },
    pendiente: { type: Boolean, default: false },
  },
  { _id: false },
);

const manualAssetSchema = new Schema(
  {
    userId: userIdPath,
    nombre: { type: String, required: true },
    tipo: { type: String, required: true, enum: ["cuenta", "ahorro", "plazo_fijo", "inversion", "inmueble", "otro"] },
    moneda: { type: String, required: true, enum: ["ARS", "USD"] },
    clase: { type: String, enum: ["bonos", "acciones", "cripto", null], default: null },
    valuaciones: { type: [assetValuationSchema], default: [] },
    movimientos: { type: [investmentMovementSchema], default: [] },
    instrumento: { type: assetInstrumentSchema, default: null },
  },
  { timestamps: true },
);

const fixedServiceSchema = new Schema(
  {
    userId: userIdPath,
    nombre: { type: String, required: true },
    monto: { type: Number, required: true, min: 0 },
    cadencia: { type: String, required: true, enum: ["mensual", "bimestral", "anual"], default: "mensual" },
    desde: { type: String, required: true },
    hasta: { type: String, default: null },
    montoDesde: { type: String, required: true },
  },
  { timestamps: true },
);

const budgetSchema = new Schema({
  userId: userIdPath,
  category: { type: String, required: true },
  topeArs: { type: Number, required: true },
  ajustaInflacion: { type: Boolean, default: false },
  periodoBase: { type: String, required: true },
});

const mailSyncRunSchema = new Schema({
  userId: userIdPath,
  source: { type: String, required: true, enum: ["gmail", "icloud"] },
  trigger: { type: String, required: true, enum: ["manual", "job"] },
  startedAt: { type: Date, required: true },
  finishedAt: { type: Date, required: true },
  status: { type: String, required: true, enum: ["ok", "error"] },
  error: { type: String, default: null },
  messagesChecked: { type: Number, required: true },
  hasMore: { type: Boolean, required: true },
});
mailSyncRunSchema.index({ userId: 1, source: 1, startedAt: -1 });

const mailAttachmentSchema = new Schema({
  userId: userIdPath,
  source: { type: String, required: true, enum: ["gmail", "icloud"] },
  messageId: { type: String, required: true },
  partId: { type: String, required: true },
  runId: { type: Schema.Types.ObjectId, ref: "MailSyncRun", required: true, index: true },
  fileName: { type: String, required: true },
  receivedAt: { type: Date, required: true },
  outcome: { type: String, required: true, enum: ["imported", "duplicate", "skipped", "failed"] },
  kind: { type: String, enum: ["statement", "coupon", "auto", "payslip", null], default: null },
  documentId: { type: String, default: null },
  detail: { type: String, required: true },
  processedAt: { type: Date, required: true },
});
mailAttachmentSchema.index({ userId: 1, source: 1, messageId: 1, partId: 1 }, { unique: true });

const TRADING_ACCOUNTS = ["fund", "wealth", "spot", "perp_usdt", "standard", "perp_coin"] as const;
const TRADING_CATEGORIES = ["deposito", "retiro", "trade", "comision", "funding", "regalo", "interno", "desconocido"] as const;

const tradingImportSchema = new Schema(
  {
    userId: userIdPath,
    uid: { type: String, default: null },
    fileName: { type: String, required: true },
    desde: { type: String, required: true },
    hasta: { type: String, required: true },
    nuevos: { type: Number, required: true },
    repetidos: { type: Number, required: true },
    ignorados: { type: Number, required: true },
  },
  { timestamps: { createdAt: "uploadedAt", updatedAt: false } },
);

const tradingEntrySchema = new Schema({
  userId: userIdPath,
  importId: { type: Schema.Types.ObjectId, ref: "TradingImport", required: true, index: true },
  cuenta: { type: String, required: true, enum: TRADING_ACCOUNTS },
  fecha: { type: Date, required: true },
  orden: { type: Number, required: true },
  tipo: { type: String, default: "" },
  detalle: { type: String, default: "" },
  monto: { type: Number, required: true },
  saldo: { type: Number, default: null },
  activo: { type: String, default: "" },
  simbolo: { type: String, default: null },
  categoria: { type: String, required: true, enum: TRADING_CATEGORIES },
  fingerprint: { type: String, required: true },
});
tradingEntrySchema.index({ userId: 1, fingerprint: 1 }, { unique: true });

statementSchema.index({ userId: 1, sourceHash: 1 }, { unique: true });
hiddenSubscriptionSchema.index({ userId: 1, key: 1 }, { unique: true });
manualSubscriptionSchema.index({ userId: 1, key: 1 }, { unique: true });
subscriptionCadenceSchema.index({ userId: 1, key: 1 }, { unique: true });
cardServiceSchema.index({ userId: 1, key: 1 }, { unique: true });
budgetSchema.index({ userId: 1, category: 1 }, { unique: true });

[
  statementSchema, transactionSchema, categoryRuleSchema, mortgageCouponSchema, autoCouponSchema, payslipSchema,
  hiddenSubscriptionSchema, manualSubscriptionSchema, subscriptionCadenceSchema, manualAssetSchema, fixedServiceSchema,
  budgetSchema, mailSyncRunSchema, mailAttachmentSchema, tradingImportSchema, tradingEntrySchema,
].forEach((schema) => schema.plugin(userScoped));

export type UserDoc = InferSchemaType<typeof userSchema>;
export type StatementDoc = InferSchemaType<typeof statementSchema>;
export type TransactionDoc = InferSchemaType<typeof transactionSchema>;
export type CategoryRuleDoc = InferSchemaType<typeof categoryRuleSchema>;
export type MortgageCouponDoc = InferSchemaType<typeof mortgageCouponSchema>;
export type AutoCouponDoc = InferSchemaType<typeof autoCouponSchema>;
export type PayslipDoc = InferSchemaType<typeof payslipSchema>;
export type InflationRateDoc = InferSchemaType<typeof inflationRateSchema>;
export type MacroSeriesDoc = InferSchemaType<typeof macroSeriesSchema>;
export type InstrumentCloseDoc = InferSchemaType<typeof instrumentCloseSchema>;
export type HiddenSubscriptionDoc = InferSchemaType<typeof hiddenSubscriptionSchema>;
export type ManualSubscriptionDoc = InferSchemaType<typeof manualSubscriptionSchema>;
export type SubscriptionCadenceDoc = InferSchemaType<typeof subscriptionCadenceSchema>;
export type ManualAssetDoc = InferSchemaType<typeof manualAssetSchema>;
export type FixedServiceDoc = InferSchemaType<typeof fixedServiceSchema>;
export type CardServiceDoc = InferSchemaType<typeof cardServiceSchema>;
export type BudgetDoc = InferSchemaType<typeof budgetSchema>;
export type MailSyncRunDoc = InferSchemaType<typeof mailSyncRunSchema>;
export type MailAttachmentDoc = InferSchemaType<typeof mailAttachmentSchema>;
export type TradingImportDoc = InferSchemaType<typeof tradingImportSchema>;
export type TradingEntryDoc = InferSchemaType<typeof tradingEntrySchema>;

export const UserModel: Model<UserDoc> = mongoose.models.User ?? mongoose.model("User", userSchema);
export const StatementModel: Model<StatementDoc> =
  mongoose.models.Statement ?? mongoose.model("Statement", statementSchema);
export const TransactionModel: Model<TransactionDoc> =
  mongoose.models.Transaction ?? mongoose.model("Transaction", transactionSchema);
export const CategoryRuleModel: Model<CategoryRuleDoc> =
  mongoose.models.CategoryRule ?? mongoose.model("CategoryRule", categoryRuleSchema);
export const MortgageCouponModel: Model<MortgageCouponDoc> =
  mongoose.models.MortgageCoupon ?? mongoose.model("MortgageCoupon", mortgageCouponSchema);
export const AutoCouponModel: Model<AutoCouponDoc> =
  mongoose.models.AutoCoupon ?? mongoose.model("AutoCoupon", autoCouponSchema);
export const PayslipModel: Model<PayslipDoc> =
  mongoose.models.Payslip ?? mongoose.model("Payslip", payslipSchema);
export const InflationRateModel: Model<InflationRateDoc> =
  mongoose.models.InflationRate ?? mongoose.model("InflationRate", inflationRateSchema);
export const MacroSeriesModel: Model<MacroSeriesDoc> =
  mongoose.models.MacroSeries ?? mongoose.model("MacroSeries", macroSeriesSchema);
export const InstrumentCloseModel: Model<InstrumentCloseDoc> =
  mongoose.models.InstrumentClose ?? mongoose.model("InstrumentClose", instrumentCloseSchema);
export const HiddenSubscriptionModel: Model<HiddenSubscriptionDoc> =
  mongoose.models.HiddenSubscription ?? mongoose.model("HiddenSubscription", hiddenSubscriptionSchema);
export const ManualSubscriptionModel: Model<ManualSubscriptionDoc> =
  mongoose.models.ManualSubscription ?? mongoose.model("ManualSubscription", manualSubscriptionSchema);
export const SubscriptionCadenceModel: Model<SubscriptionCadenceDoc> =
  mongoose.models.SubscriptionCadence
  ?? mongoose.model("SubscriptionCadence", subscriptionCadenceSchema, "annualsubscriptions");
export const ManualAssetModel: Model<ManualAssetDoc> =
  mongoose.models.ManualAsset ?? mongoose.model("ManualAsset", manualAssetSchema);
export const FixedServiceModel: Model<FixedServiceDoc> =
  mongoose.models.FixedService ?? mongoose.model("FixedService", fixedServiceSchema);
export const CardServiceModel: Model<CardServiceDoc> =
  mongoose.models.CardService ?? mongoose.model("CardService", cardServiceSchema);
export const BudgetModel: Model<BudgetDoc> =
  mongoose.models.Budget ?? mongoose.model("Budget", budgetSchema);
export const MailSyncRunModel: Model<MailSyncRunDoc> =
  mongoose.models.MailSyncRun ?? mongoose.model("MailSyncRun", mailSyncRunSchema);
export const MailAttachmentModel: Model<MailAttachmentDoc> =
  mongoose.models.MailAttachment ?? mongoose.model("MailAttachment", mailAttachmentSchema);
export const TradingImportModel: Model<TradingImportDoc> =
  mongoose.models.TradingImport ?? mongoose.model("TradingImport", tradingImportSchema);
export const TradingEntryModel: Model<TradingEntryDoc> =
  mongoose.models.TradingEntry ?? mongoose.model("TradingEntry", tradingEntrySchema);

export const USER_SCOPED_MODEL_NAMES = [
  "Statement", "Transaction", "CategoryRule", "MortgageCoupon", "AutoCoupon", "Payslip", "HiddenSubscription",
  "ManualSubscription", "SubscriptionCadence", "ManualAsset", "FixedService", "CardService", "Budget", "MailSyncRun", "MailAttachment",
  "TradingImport", "TradingEntry",
] as const;
