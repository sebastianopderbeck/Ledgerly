import { Router } from "express";
import type { FilterQuery, Types } from "mongoose";
import { userIdOf } from "../../auth/requireUser.js";
import { asyncHandler } from "../errors.js";
import { StatementModel, TransactionModel, type TransactionDoc, type StatementDoc } from "../../db/models.js";
import { signedAmountOf } from "../../db/signedAmount.js";
import { computeFutureInstallments, computeFutureInstallmentsDetail, remainingInstallmentDebt } from "../../stats/futureInstallments.js";
import { representativeRateDate, consumptionMonth } from "../../stats/monthlyUsd.js";
import { latestStatementIdsPerIssuer } from "../../stats/lastStatement.js";
import { fetchOficialRate } from "../../fx/dollarRate.js";
import { buildInstallmentPurchases, type InstallmentOccurrence } from "../../stats/installmentPurchases.js";
import { statementDueDate } from "../../stats/statementDueDate.js";
import { paidByMonth } from "../../stats/paidByMonth.js";
import type { Currency, MonthlyUsdStat } from "@ledgerly/shared";
import { monthInYears, parseYears, yearDateRanges } from "../yearFilter.js";

function baseMatch(q: Record<string, unknown>, userId: Types.ObjectId): FilterQuery<TransactionDoc> {
  const currency = q.currency === "USD" ? "USD" : "ARS";
  const match: FilterQuery<TransactionDoc> = { userId, type: "purchase", currency };
  if (typeof q.cardLabel === "string") match.cardLabel = q.cardLabel;
  if (typeof q.from === "string" || typeof q.to === "string") {
    match.date = {};
    if (typeof q.from === "string") match.date.$gte = new Date(q.from);
    if (typeof q.to === "string") match.date.$lte = new Date(q.to);
  }
  const years = parseYears(q.year);
  if (years) match.$or = yearDateRanges(years);
  return match;
}

async function latestStatementInstallmentTxs(q: Record<string, unknown>, userId: Types.ObjectId) {
  const statementFilter = typeof q.cardLabel === "string" ? { userId, cardLabel: q.cardLabel } : { userId };
  const statements = await StatementModel.find(statementFilter).lean();
  const ids = latestStatementIdsPerIssuer(
    statements.map((s) => ({
      id: s._id,
      issuer: s.issuer,
      closingDate: s.closingDate ?? null,
      uploadedAt: (s as unknown as { uploadedAt: Date }).uploadedAt,
    })),
  );
  return TransactionModel.find({ userId, type: "purchase", isInstallment: true, statementId: { $in: ids } }).lean();
}

const isoDay = (date: Date | null | undefined): string | null => (date ? date.toISOString().slice(0, 10) : null);

async function installmentOccurrences(cardLabel: unknown, userId: Types.ObjectId): Promise<InstallmentOccurrence[]> {
  const statements = await StatementModel.find(typeof cardLabel === "string" ? { userId, cardLabel } : { userId }).lean();
  const paymentDates = new Map(statements.map((s) => [
    String(s._id),
    statementDueDate({ dueDate: isoDay(s.dueDate), closingDate: isoDay(s.closingDate) }),
  ]));
  const txs = await TransactionModel.find({
    userId, type: "purchase", direction: "debit", currency: "ARS", isInstallment: true,
    statementId: { $in: statements.map((s) => s._id) },
  }).lean();
  return txs.flatMap((t) => {
    const paymentDate = paymentDates.get(String(t.statementId)) ?? null;
    const installmentCurrent = t.installmentCurrent ?? null;
    const installmentTotal = t.installmentTotal ?? null;
    if (paymentDate === null || installmentCurrent === null || installmentTotal === null) return [];
    return [{
      cardLabel: t.cardLabel,
      merchant: t.merchant,
      category: t.category,
      date: t.date.toISOString().slice(0, 10),
      amount: t.amount,
      installmentCurrent,
      installmentTotal,
      comprobante: t.comprobante ?? null,
      paymentDate,
    }];
  });
}

export const statsRouter = Router();

statsRouter.get("/by-category", asyncHandler(async (req, res) => {
  const rows = await TransactionModel.aggregate([
    { $match: baseMatch(req.query as Record<string, unknown>, userIdOf(req)) },
    { $group: { _id: "$category", total: { $sum: signedAmountOf() }, count: { $sum: 1 } } },
    { $project: { _id: 0, category: "$_id", total: 1, count: 1 } },
    { $sort: { total: -1 } },
  ]);
  res.json(rows);
}));

statsRouter.get("/last-statement/by-category", asyncHandler(async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const currency = q.currency === "USD" ? "USD" : "ARS";
  const userId = userIdOf(req);
  const filter: FilterQuery<StatementDoc> = { userId };
  if (typeof q.cardLabel === "string") filter.cardLabel = q.cardLabel;
  const statements = await StatementModel.find(filter).lean();
  const ids = latestStatementIdsPerIssuer(
    statements.map((s) => ({
      id: s._id,
      issuer: s.issuer,
      closingDate: s.closingDate ?? null,
      uploadedAt: (s as unknown as { uploadedAt: Date }).uploadedAt,
    })),
  );
  if (ids.length === 0) {
    res.json([]);
    return;
  }
  const usdToArs = currency === "ARS" ? await fetchOficialRate(new Date().toISOString().slice(0, 10)) : null;
  const currencies = usdToArs === null ? [currency] : ["ARS", "USD"];
  const amountInCurrency = usdToArs === null
    ? "$amount"
    : { $cond: [{ $eq: ["$currency", "USD"] }, { $multiply: ["$amount", usdToArs] }, "$amount"] };
  const rows = await TransactionModel.aggregate([
    { $match: { userId, type: "purchase", currency: { $in: currencies }, statementId: { $in: ids } } },
    { $group: { _id: "$category", total: { $sum: signedAmountOf(amountInCurrency) }, count: { $sum: 1 } } },
    { $project: { _id: 0, category: "$_id", total: 1, count: 1 } },
    { $sort: { total: -1 } },
  ]);
  res.json(rows);
}));

statsRouter.get("/monthly", asyncHandler(async (req, res) => {
  const rows = await TransactionModel.aggregate([
    { $match: baseMatch(req.query as Record<string, unknown>, userIdOf(req)) },
    { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$date" } }, total: { $sum: signedAmountOf() }, count: { $sum: 1 } } },
    { $project: { _id: 0, month: "$_id", total: 1, count: 1 } },
    { $sort: { month: 1 } },
  ]);
  res.json(rows);
}));

const statementFilterOf = (q: Record<string, unknown>, userId: Types.ObjectId): FilterQuery<StatementDoc> =>
  (typeof q.cardLabel === "string" ? { userId, cardLabel: q.cardLabel } : { userId });

const monthRangeOf = (q: Record<string, unknown>): ((month: string) => boolean) => {
  const fromMonth = typeof q.from === "string" ? q.from.slice(0, 7) : null;
  const toMonth = typeof q.to === "string" ? q.to.slice(0, 7) : null;
  return (month) => (fromMonth === null || month >= fromMonth) && (toMonth === null || month <= toMonth);
};

statsRouter.get("/paid-monthly", asyncHandler(async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const currency: Currency = q.currency === "USD" ? "USD" : "ARS";
  const statements = await StatementModel.find(statementFilterOf(q, userIdOf(req))).lean();
  const inMonthRange = monthRangeOf(q);
  const years = parseYears(q.year);
  const paid = paidByMonth(statements.map((statement) => ({
    issuer: statement.issuer,
    closingDate: isoDay(statement.closingDate),
    dueDate: isoDay(statement.dueDate),
    saldoArs: statement.totals?.saldoActual?.ars ?? 0,
    saldoUsd: statement.totals?.saldoActual?.usd ?? 0,
    uploadedAt: (statement as unknown as { uploadedAt: Date }).uploadedAt.toISOString(),
  })), currency);
  res.json(paid.filter(({ month }) => monthInYears(month, years) && inMonthRange(month)));
}));

statsRouter.get("/monthly-usd", asyncHandler(async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const inMonthRange = monthRangeOf(q);
  const statements = await StatementModel.find(statementFilterOf(q, userIdOf(req))).lean();
  const totalArsByMonth = new Map<string, number>();
  for (const statement of statements) {
    if (!statement.closingDate) continue;
    const month = consumptionMonth(statement.closingDate.toISOString().slice(0, 10));
    totalArsByMonth.set(month, (totalArsByMonth.get(month) ?? 0) + (statement.totals?.saldoActual?.ars ?? 0));
  }
  const years = parseYears(q.year);
  const months = [...totalArsByMonth.keys()].filter((month) => monthInYears(month, years) && inMonthRange(month)).sort();
  const today = new Date().toISOString().slice(0, 10);
  const result: MonthlyUsdStat[] = [];
  for (const month of months) {
    const totalArs = totalArsByMonth.get(month)!;
    const rate = await fetchOficialRate(representativeRateDate(month, today));
    result.push({ month, totalArs, rate, totalUsd: rate ? totalArs / rate : null });
  }
  res.json(result);
}));

statsRouter.get("/top-merchants", asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10)));
  const rows = await TransactionModel.aggregate([
    { $match: baseMatch(req.query as Record<string, unknown>, userIdOf(req)) },
    { $group: { _id: "$merchant", total: { $sum: signedAmountOf() }, count: { $sum: 1 } } },
    { $project: { _id: 0, merchant: "$_id", total: 1, count: 1 } },
    { $sort: { total: -1 } },
    { $limit: limit },
  ]);
  res.json(rows);
}));

statsRouter.get("/future-installments", asyncHandler(async (req, res) => {
  const currency: Currency = req.query.currency === "USD" ? "USD" : "ARS";
  const txs = await latestStatementInstallmentTxs(req.query as Record<string, unknown>, userIdOf(req));
  const mapped = txs.map((t) => ({
    date: t.date.toISOString().slice(0, 10),
    amount: t.amount, currency: t.currency as Currency,
    isInstallment: t.isInstallment, installmentCurrent: t.installmentCurrent ?? null, installmentTotal: t.installmentTotal ?? null,
  }));
  const years = parseYears(req.query.year);
  res.json(computeFutureInstallments(mapped, currency).filter((row) => monthInYears(row.month, years)));
}));

statsRouter.get("/future-installments/detail", asyncHandler(async (req, res) => {
  const currency: Currency = req.query.currency === "USD" ? "USD" : "ARS";
  const txs = await latestStatementInstallmentTxs(req.query as Record<string, unknown>, userIdOf(req));
  const mapped = txs.map((t) => ({
    date: t.date.toISOString().slice(0, 10),
    amount: t.amount, currency: t.currency as Currency,
    isInstallment: t.isInstallment, installmentCurrent: t.installmentCurrent ?? null, installmentTotal: t.installmentTotal ?? null,
    merchant: t.merchant, category: t.category,
  }));
  const years = parseYears(req.query.year);
  res.json(computeFutureInstallmentsDetail(mapped, currency).filter((row) => monthInYears(row.month, years)));
}));

statsRouter.get("/summary", asyncHandler(async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const currency: Currency = q.currency === "USD" ? "USD" : "ARS";
  const userId = userIdOf(req);
  const [agg] = await TransactionModel.aggregate([
    { $match: baseMatch(q, userId) },
    { $group: { _id: null, totalPurchases: { $sum: signedAmountOf() }, transactionCount: { $sum: 1 } } },
  ]);
  const cardLabel = q.cardLabel;
  const installmentTxs = await latestStatementInstallmentTxs(q, userId);
  const installments = installmentTxs.map((t) => ({
    date: t.date.toISOString().slice(0, 10),
    amount: t.amount, currency: t.currency as Currency,
    isInstallment: t.isInstallment, installmentCurrent: t.installmentCurrent ?? null, installmentTotal: t.installmentTotal ?? null,
  }));
  const years = parseYears(q.year);
  const futureInstallmentTotal = years === null
    ? remainingInstallmentDebt(installments, currency)
    : computeFutureInstallments(installments, currency)
      .filter((row) => monthInYears(row.month, years))
      .reduce((acc, row) => acc + row.total, 0);
  res.json({
    currency,
    totalPurchases: agg?.totalPurchases ?? 0,
    transactionCount: agg?.transactionCount ?? 0,
    statementCount: await StatementModel.countDocuments(typeof cardLabel === "string" ? { userId, cardLabel } : { userId }),
    futureInstallmentTotal,
  });
}));

statsRouter.get("/installment-purchases", asyncHandler(async (req, res) => {
  const years = parseYears(req.query.year);
  const purchases = buildInstallmentPurchases(await installmentOccurrences(req.query.cardLabel, userIdOf(req)));
  res.json(purchases.filter((purchase) => monthInYears(purchase.purchaseDate.slice(0, 7), years)));
}));
