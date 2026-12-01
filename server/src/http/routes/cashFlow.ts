import { Router } from "express";
import type { Types } from "mongoose";
import { fixedServiceCadenciaSchema, type SubscriptionDTO } from "@ledgerly/shared";
import { asyncHandler } from "../errors.js";
import { userIdOf } from "../../auth/requireUser.js";
import { loadSubscriptionInputs } from "../loadSubscriptions.js";
import { loadCardServiceGroups } from "../loadCardServices.js";
import { toCardServiceDTO, type CardServiceGroup } from "../../stats/cardServices.js";
import {
  AutoCouponModel, FixedServiceModel, InflationRateModel, MacroSeriesModel, MortgageCouponModel, PayslipModel, StatementModel,
  TransactionModel,
} from "../../db/models.js";
import { latestStatementIdsPerIssuer, type StatementRecency } from "../../stats/lastStatement.js";
import { computeCreditProgress, type CouponInput } from "../../stats/amortization.js";
import { AUTO_CUOTAS_TOTALES } from "../../stats/autoProgress.js";
import { autoMonthlyGrowth, mortgageMonthlyGrowth } from "../../stats/planGrowth.js";
import type { RatePoint } from "../../stats/rateOnDate.js";
import { expectedMonthlyInflation, type MonthlyInflation, type SalaryInflation } from "../../stats/salaryRaise.js";
import {
  autoChargesByStatement, buildCashFlow, servicesByStatement, subscriptionsByStatement, toCashFlowCard, SIN_SUSCRIPCIONES,
  type CashFlowCard, type CashFlowCardService, type CashFlowCoupon, type CashFlowPayslip, type CashFlowService, type CashFlowStatement,
  type CashFlowSubscription, type InstallmentTxInput, type StatementSubscriptions,
} from "../../stats/cashFlow.js";
import { detectSubscriptionRuns, isCounted, type DetectedSubscription } from "../../stats/subscriptions.js";

interface MoneyPairRow {
  ars: number;
  usd: number;
}

interface StatementRow {
  _id: Types.ObjectId;
  issuer: string;
  cardLabel: string;
  closingDate?: Date | null;
  dueDate?: Date | null;
  totals?: { saldoActual?: MoneyPairRow | null } | null;
}

interface PayslipRow {
  fechaPago: Date;
  tipo: CashFlowPayslip["tipo"];
  neto: number;
}

interface InstallmentRow {
  statementId: Types.ObjectId;
  amount: number;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
}

interface FixedServiceRow {
  monto: number;
  cadencia?: string | null;
  desde: string;
  hasta?: string | null;
  montoDesde?: string | null;
}

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

const isoDayOrNull = (date: Date | null | undefined): string | null => (date ? isoDay(date) : null);

const uploadedAtOf = (statement: StatementRow): Date => (statement as unknown as { uploadedAt: Date }).uploadedAt;

const toRecency = (statement: StatementRow): StatementRecency<Types.ObjectId> => ({
  id: statement._id,
  issuer: statement.issuer,
  closingDate: statement.closingDate ?? null,
  uploadedAt: uploadedAtOf(statement),
});

const toFlowStatement = (
  statement: StatementRow,
  suscripciones: StatementSubscriptions = SIN_SUSCRIPCIONES,
  serviciosArs = 0,
  autoArs = 0,
): CashFlowStatement => ({
  issuer: statement.issuer,
  cardLabel: statement.cardLabel,
  closingDate: isoDayOrNull(statement.closingDate),
  dueDate: isoDayOrNull(statement.dueDate),
  saldoArs: statement.totals?.saldoActual?.ars ?? 0,
  saldoUsd: statement.totals?.saldoActual?.usd ?? 0,
  ...suscripciones,
  serviciosArs,
  autoArs,
  uploadedAt: uploadedAtOf(statement).toISOString(),
});

const toFlowPayslip = ({ fechaPago, tipo, neto }: PayslipRow): CashFlowPayslip => ({ fechaPago: isoDay(fechaPago), tipo, neto });

const toFlowCoupon = (fecha: Date, cuotaNro: number, monto: number): CashFlowCoupon => ({ fecha: isoDay(fecha), cuotaNro, monto });

const toCouponInput = (coupon: CouponInput): CouponInput => ({
  prestamoNro: coupon.prestamoNro,
  cuotaNro: coupon.cuotaNro,
  capital: coupon.capital,
  intereses: coupon.intereses,
  seguroIncendio: coupon.seguroIncendio,
  totalDebitado: coupon.totalDebitado,
  cuotaPuraUva: coupon.cuotaPuraUva,
  cotizacionUva: coupon.cotizacionUva,
  tna: coupon.tna,
});

const toRatePoint = ({ fecha, valor }: RatePoint): RatePoint => ({ fecha, valor });

const toInstallmentTx = (tx: InstallmentRow): InstallmentTxInput => ({
  amount: tx.amount,
  installmentCurrent: tx.installmentCurrent ?? null,
  installmentTotal: tx.installmentTotal ?? null,
});

const toFlowService = ({ monto, cadencia, desde, hasta, montoDesde }: FixedServiceRow): CashFlowService => ({
  monto,
  cadencia: fixedServiceCadenciaSchema.catch("mensual").parse(cadencia),
  desde,
  hasta: hasta ?? null,
  montoDesde: montoDesde ?? desde,
});

const toFlowSubscription = ({ issuer, moneda, montoActual, cadencia, proximoCobro }: SubscriptionDTO): CashFlowSubscription =>
  ({ issuer, moneda, monto: montoActual, cadencia, proximoCobro });

const toFlowCardService = (group: CardServiceGroup): CashFlowCardService => {
  const { issuer, ultimoMonto, ultimoCargo } = toCardServiceDTO(group);
  return { issuer, monto: ultimoMonto, ultimoCargo };
};

const statementSubscriptions = (detected: DetectedSubscription[]): Map<string, StatementSubscriptions> =>
  subscriptionsByStatement(detected.filter(({ subscription }) => !subscription.oculta).flatMap(({ run }) => run));

const latestCards = (statements: StatementRow[], latestIds: Types.ObjectId[], txs: InstallmentRow[]): CashFlowCard[] => {
  const latest = new Set(latestIds.map(String));
  return statements
    .filter((statement) => latest.has(String(statement._id)))
    .flatMap((statement) => {
      const own = txs.filter((tx) => String(tx.statementId) === String(statement._id)).map(toInstallmentTx);
      const card = toCashFlowCard(toFlowStatement(statement), own);
      return card ? [card] : [];
    });
};

interface InflationRow {
  periodo: string;
  variacionMensual: number;
}

const toMonthlyInflation = ({ periodo, variacionMensual }: InflationRow): MonthlyInflation => ({ periodo, variacion: variacionMensual / 100 });

const salaryInflation = (rows: InflationRow[], rem12m: number | null): SalaryInflation => {
  const publicada = rows.map(toMonthlyInflation);
  return { publicada, esperadaMensual: expectedMonthlyInflation(rem12m, publicada) };
};

export const cashFlowRouter = Router();

cashFlowRouter.get("/", asyncHandler(async (req, res) => {
  const userId = userIdOf(req);
  const today = new Date().toISOString().slice(0, 10);
  const [
    payslips, statements, mortgageCoupons, autoCoupons, usdPoints, uvaPoints, inflationRows, lastRem, fixedServices, subscriptionInputs,
    cardServiceGroups,
  ] = await Promise.all([
    PayslipModel.find({ userId }).lean(),
    StatementModel.find({ userId }).lean(),
    MortgageCouponModel.find({ userId }).sort({ cuotaNro: 1 }).lean(),
    AutoCouponModel.find({ userId }).sort({ cuotaNro: 1 }).lean(),
    MacroSeriesModel.find({ serie: "usd_oficial" }).sort({ fecha: 1 }).lean(),
    MacroSeriesModel.find({ serie: "uva" }).sort({ fecha: 1 }).lean(),
    InflationRateModel.find().lean(),
    MacroSeriesModel.findOne({ serie: "rem_12m" }).sort({ fecha: -1 }).lean(),
    FixedServiceModel.find({ userId }).lean(),
    loadSubscriptionInputs(today, userId),
    loadCardServiceGroups(userId),
  ]);
  const latestIds = latestStatementIdsPerIssuer(statements.map(toRecency));
  const installmentTxs = await TransactionModel.find({
    userId, statementId: { $in: latestIds }, type: "purchase", isInstallment: true, currency: "ARS",
  }).lean();
  const credit = computeCreditProgress(mortgageCoupons.map(toCouponInput));
  const detected = detectSubscriptionRuns(subscriptionInputs.txs, { ...subscriptionInputs.ctx, cotizacion: null });
  const subscriptions = detected.map(({ subscription }) => subscription).filter(isCounted).map(toFlowSubscription);
  const porResumen = statementSubscriptions(detected);
  const serviciosPorResumen = servicesByStatement(cardServiceGroups.flatMap(({ charges }) => charges));
  const autoFlowCoupons = autoCoupons.map((coupon) => toFlowCoupon(coupon.fechaVencimiento, coupon.cuotaNro, coupon.totalAPagar));
  const autoCardTxs = await TransactionModel.find({
    userId, type: "purchase", currency: "ARS", amount: { $in: autoFlowCoupons.map(({ monto }) => monto) },
  }).lean();
  const autoPorResumen = autoChargesByStatement(
    autoCardTxs.map((tx) => ({ statementId: String(tx.statementId), amount: tx.amount, date: isoDay(tx.date) })),
    autoFlowCoupons,
  );
  res.json(buildCashFlow({
    today,
    payslips: payslips.map(toFlowPayslip),
    statements: statements.map((statement) => {
      const id = String(statement._id);
      return toFlowStatement(statement, porResumen.get(id), serviciosPorResumen.get(id), autoPorResumen.get(id));
    }),
    cards: latestCards(statements, latestIds, installmentTxs),
    mortgage: {
      coupons: mortgageCoupons.map((coupon) => toFlowCoupon(coupon.fechaDebito, coupon.cuotaNro, coupon.totalDebitado)),
      cuotasTotales: credit?.cuotasTotales ?? null,
      aumentoMensual: mortgageMonthlyGrowth(
        uvaPoints.map(toRatePoint),
        mortgageCoupons.map((coupon) => ({ cuotaNro: coupon.cuotaNro, valor: coupon.cotizacionUva })),
      ),
    },
    auto: {
      coupons: autoFlowCoupons,
      cuotasTotales: AUTO_CUOTAS_TOTALES,
      aumentoMensual: autoMonthlyGrowth(autoCoupons.map((coupon) => ({ cuotaNro: coupon.cuotaNro, valor: coupon.valorMovil }))),
    },
    usdRates: usdPoints.map(toRatePoint),
    inflacion: salaryInflation(inflationRows, lastRem?.valor ?? null),
    services: fixedServices.map(toFlowService),
    subscriptions,
    cardServices: cardServiceGroups.map(toFlowCardService),
  }));
}));
