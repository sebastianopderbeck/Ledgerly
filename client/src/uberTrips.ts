import type { Issuer, StatementDTO, TransactionDTO } from "@ledgerly/shared";
import { addMonths, monthOf } from "./isoDate.js";
import { completeMonthRange, type MonthRange } from "./statementCoverage.js";

export const UBER_CARD_WINDOW_MONTHS = 3;
export const UBER_BAR_MONTHS = 12;

const UBER_WORD = "UBER";
const NON_TRIP_WORDS = new Set(["EATS", "ONE", "CASH"]);
const NAME_SEPARATORS = /[^A-Z0-9]+/;

export interface UberMovement {
  id: string;
  date: string;
  month: string;
  amount: number;
  isRefund: boolean;
  description: string;
  statementId: string;
  issuer: Issuer;
  cardLabel: string;
}

export interface UberMonth {
  month: string;
  total: number;
  trips: number;
  tripsAmount: number;
  partial: boolean;
}

export type UberBarTone = "selected" | "normal" | "partial";

export interface UberBar extends UberMonth {
  tone: UberBarTone;
}

export const isUberName = (merchant: string): boolean => {
  const words = merchant.toUpperCase().split(NAME_SEPARATORS).filter((word) => word !== "");
  return words.some((word, index) => word === UBER_WORD && !NON_TRIP_WORDS.has(words[index + 1] ?? ""));
};

const isTrip = ({ direction, type }: TransactionDTO): boolean => direction === "debit" && type === "purchase";

const isRefund = ({ direction }: TransactionDTO): boolean => direction === "credit";

const toMovement = (transaction: TransactionDTO): UberMovement => ({
  id: transaction.id,
  date: transaction.date,
  month: monthOf(transaction.date),
  amount: transaction.amount,
  isRefund: isRefund(transaction),
  description: transaction.descriptionRaw,
  statementId: transaction.statementId,
  issuer: transaction.issuer,
  cardLabel: transaction.cardLabel,
});

const byDateThenId = (a: UberMovement, b: UberMovement): number => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

export const uberMovements = (transactions: TransactionDTO[]): UberMovement[] =>
  transactions
    .filter((transaction) => transaction.currency === "ARS" && isUberName(transaction.merchant))
    .filter((transaction) => isTrip(transaction) || isRefund(transaction))
    .map(toMovement)
    .sort(byDateThenId);

const latestMonth = (movements: UberMovement[]): string =>
  movements.reduce((latest, { month }) => (month > latest ? month : latest), movements[0].month);

export const uberCompleteRange = (movements: UberMovement[], statements: StatementDTO[]): MonthRange | null => {
  if (movements.length === 0) return null;
  const windowStart = addMonths(latestMonth(movements), -(UBER_CARD_WINDOW_MONTHS - 1));
  const cards = new Set(movements.filter(({ month }) => month >= windowStart).map(({ issuer }) => issuer));
  return completeMonthRange(statements.filter(({ issuer }) => cards.has(issuer)));
};

const monthsBetween = (desde: string, hasta: string): string[] => {
  const months: string[] = [];
  for (let month = desde; month <= hasta; month = addMonths(month, 1)) months.push(month);
  return months;
};

const monthTotals = (month: string, movements: UberMovement[], partial: boolean): UberMonth => {
  const ofMonth = movements.filter((movement) => movement.month === month);
  const trips = ofMonth.filter(({ isRefund: refund }) => !refund);
  const refunds = ofMonth.filter(({ isRefund: refund }) => refund);
  const tripsAmount = trips.reduce((sum, { amount }) => sum + amount, 0);
  const refundsAmount = refunds.reduce((sum, { amount }) => sum + amount, 0);
  return { month, total: tripsAmount - refundsAmount, trips: trips.length, tripsAmount, partial };
};

export const uberMonths = (movements: UberMovement[], range: MonthRange | null): UberMonth[] => {
  if (movements.length === 0) return [];
  const desde = range?.desde ?? movements[0].month;
  const hasta = latestMonth(movements);
  return monthsBetween(desde, hasta).map((month) => monthTotals(month, movements, range === null || month > range.hasta));
};

export const defaultUberMonth = (months: UberMonth[]): string | null =>
  months.filter(({ partial }) => !partial).at(-1)?.month ?? months.at(-1)?.month ?? null;

const toneOf = (month: UberMonth, selected: string): UberBarTone => {
  if (month.month === selected) return "selected";
  return month.partial ? "partial" : "normal";
};

export const uberBarWindow = (months: UberMonth[], selected: string): UberBar[] => {
  const index = months.findIndex(({ month }) => month === selected);
  const end = index >= 0 && index < months.length - UBER_BAR_MONTHS ? index + 1 : months.length;
  return months.slice(Math.max(0, end - UBER_BAR_MONTHS), end).map((month) => ({ ...month, tone: toneOf(month, selected) }));
};
