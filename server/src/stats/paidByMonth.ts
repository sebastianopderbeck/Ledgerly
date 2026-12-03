import type { Currency, MonthlyStat, MonthlyUsdStat } from "@ledgerly/shared";
import { dedupeStatements } from "./dedupeStatements.js";
import { monthOf } from "./months.js";
import { statementDueDate } from "./statementDueDate.js";

export interface PaidStatement {
  issuer: string;
  closingDate: string | null;
  dueDate: string | null;
  saldoArs: number;
  saldoUsd: number;
  uploadedAt: string;
}

const roundCents = (value: number): number => Math.round(value * 100) / 100;

export function paidByMonth(statements: PaidStatement[], currency: Currency): MonthlyStat[] {
  const byMonth = new Map<string, MonthlyStat>();
  dedupeStatements(statements).forEach((statement) => {
    const vence = statementDueDate(statement);
    const amount = currency === "USD" ? statement.saldoUsd : statement.saldoArs;
    if (!vence || amount <= 0) return;
    const month = monthOf(vence);
    const current = byMonth.get(month) ?? { month, total: 0, count: 0 };
    byMonth.set(month, { month, total: current.total + amount, count: current.count + 1 });
  });
  return [...byMonth.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((stat) => ({ ...stat, total: roundCents(stat.total) }));
}

export const paidMonths = (ars: MonthlyStat[], usd: MonthlyStat[]): string[] =>
  [...new Set([...ars, ...usd].map(({ month }) => month))].sort();

const totalIn = (stats: MonthlyStat[], month: string): number => stats.find((stat) => stat.month === month)?.total ?? 0;

export function paidInUsd(
  months: string[],
  ars: MonthlyStat[],
  usd: MonthlyStat[],
  rates: Map<string, number | null>,
): MonthlyUsdStat[] {
  return months.map((month) => {
    const totalArs = totalIn(ars, month);
    const rate = rates.get(month) ?? null;
    return { month, totalArs, rate, totalUsd: rate ? roundCents(totalArs / rate + totalIn(usd, month)) : null };
  });
}
