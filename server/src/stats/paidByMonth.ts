import type { Currency, MonthlyStat } from "@ledgerly/shared";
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
