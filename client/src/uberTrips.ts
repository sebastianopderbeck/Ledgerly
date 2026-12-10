import type { Issuer, StatementDTO, TransactionDTO } from "@ledgerly/shared";
import { addMonths, monthOf } from "./isoDate.js";
import { completeMonthRange, type MonthRange } from "./statementCoverage.js";

interface RideApp {
  word: string;
  nonTripWords: ReadonlySet<string>;
}

const RIDE_APPS: RideApp[] = [
  { word: "UBER", nonTripWords: new Set(["EATS", "ONE", "CASH"]) },
  { word: "UBR", nonTripWords: new Set() },
  { word: "DIDI", nonTripWords: new Set(["FOOD"]) },
  { word: "CABIFY", nonTripWords: new Set() },
];

export const UBER_CARD_WINDOW_MONTHS = 3;
export const UBER_BAR_MONTHS = 12;
export const UBER_TRANSACTIONS_QUERY = { search: RIDE_APPS.map(({ word }) => word.toLowerCase()), currency: "ARS" as const };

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

const isAppTrip = (words: string[], { word: appWord, nonTripWords }: RideApp): boolean =>
  words.includes(appWord) && !words.some((word, index) => word === appWord && nonTripWords.has(words[index + 1] ?? ""));

export const isRideName = (merchant: string): boolean => {
  const words = merchant.toUpperCase().split(NAME_SEPARATORS).filter((word) => word !== "");
  return RIDE_APPS.some((app) => isAppTrip(words, app));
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
    .filter((transaction) => transaction.currency === "ARS" && isRideName(transaction.merchant))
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
  const hasta = latestMonth(movements);
  const coverage = range !== null && range.desde <= hasta ? range : null;
  const firstMonth = movements[0].month;
  const desde = coverage === null || coverage.desde < firstMonth ? firstMonth : coverage.desde;
  return monthsBetween(desde, hasta).map((month) => monthTotals(month, movements, coverage === null || month > coverage.hasta));
};

export const defaultUberMonth = (months: UberMonth[]): string | null =>
  months.filter(({ partial }) => !partial).at(-1)?.month ?? months.at(-1)?.month ?? null;

export const uberSelectedMonth = (months: UberMonth[], chosen: string | null): string | null =>
  (months.some(({ month }) => month === chosen) ? chosen : defaultUberMonth(months));

const toneOf = (month: UberMonth, selected: string): UberBarTone => {
  if (month.month === selected) return "selected";
  return month.partial ? "partial" : "normal";
};

const windowEnding = (months: UberMonth[], end: number): UberMonth[] => months.slice(Math.max(0, end - UBER_BAR_MONTHS), end);

const anchoredWindow = (months: UberMonth[], selected: string, anchor: string | null): UberMonth[] | null => {
  const anchorIndex = anchor === null ? -1 : months.findIndex(({ month }) => month === anchor);
  if (anchorIndex < 0) return null;
  const window = windowEnding(months, anchorIndex + 1);
  return window.some(({ month }) => month === selected) ? window : null;
};

const defaultWindow = (months: UberMonth[], selected: string): UberMonth[] => {
  const index = months.findIndex(({ month }) => month === selected);
  const end = index >= 0 && index < months.length - UBER_BAR_MONTHS ? index + 1 : months.length;
  return windowEnding(months, end);
};

export const uberBarWindow = (months: UberMonth[], selected: string, anchor: string | null = null): UberBar[] =>
  (anchoredWindow(months, selected, anchor) ?? defaultWindow(months, selected)).map((month) => ({ ...month, tone: toneOf(month, selected) }));
