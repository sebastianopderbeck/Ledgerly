import type { StatementDTO } from "@ledgerly/shared";
import { formatMoney, formatMonthLabel } from "./format.js";
import { formatMonthYear, formatWeekdayShort } from "./isoDate.js";
import type { UberMonth, UberMovement } from "./uberTrips.js";

export const UBER_BASELINE_MONTHS = 3;

export interface UberKpis {
  monthLabel: string;
  total: number;
  totalSub: string;
  baselineLabel: string;
  baseline: number | null;
  baselineSub: string;
  trips: number;
  tripsSub: string;
  yearTotal: number;
  yearSub: string;
}

export interface UberTripRow {
  id: string;
  dayLabel: string;
  description: string;
  amount: number;
}

export interface UberStatementGroup {
  key: string;
  title: string;
  subtotal: number;
  rows: UberTripRow[];
}

export interface UberMonthView {
  month: string;
  partial: boolean;
  kpis: UberKpis;
  listTitle: string;
  listCount: string;
  groups: UberStatementGroup[];
  emptyMessage: string | null;
}

export interface UberMonthViewInput {
  months: UberMonth[];
  movements: UberMovement[];
  statements: StatementDTO[];
  selected: string;
}

interface Baseline {
  average: number;
  count: number;
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const monthTitle = (month: string): string => formatMonthLabel(month).split(" ")[0];

const monthName = (month: string): string => monthTitle(month).toLowerCase();

const percentChange = (value: number, reference: number): number => Math.round((value / reference - 1) * 100);

export const uberTripsLabel = (count: number): string => `${count} ${count === 1 ? "viaje" : "viajes"}`;

const formatFullDate = (fecha: string): string => {
  const [year, month, day] = fecha.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};

const dayLabelOf = (fecha: string): string =>
  `${capitalize(formatWeekdayShort(fecha))} ${Number(fecha.slice(8, 10))} ${formatMonthYear(fecha).slice(0, 3)}`;

const firstMonthSub = (current: UberMonth, hasEarlierTrips: boolean): string =>
  (hasEarlierTrips || current.trips === 0 ? "sin mes anterior para comparar" : "primer mes con viajes");

const totalSubOf = (current: UberMonth, previous: UberMonth | undefined, hasEarlierTrips: boolean): string => {
  if (current.partial) return "parcial";
  if (previous === undefined) return firstMonthSub(current, hasEarlierTrips);
  const name = monthName(previous.month);
  if (previous.total <= 0) return previous.trips === 0 ? `sin viajes en ${name}` : `sin gasto en ${name}`;
  const change = percentChange(current.total, previous.total);
  if (change > 0) return `▲ ${change}% vs ${name}`;
  if (change < 0) return `▼ ${Math.abs(change)}% vs ${name}`;
  return `igual que ${name}`;
};

const baselineOf = (before: UberMonth[]): Baseline | null => {
  const complete = before.filter(({ partial }) => !partial).slice(-UBER_BASELINE_MONTHS);
  if (complete.length === 0) return null;
  return { average: complete.reduce((sum, { total }) => sum + total, 0) / complete.length, count: complete.length };
};

const baselineLabelOf = (baseline: Baseline | null): string => {
  const count = baseline?.count ?? UBER_BASELINE_MONTHS;
  return `Promedio ${count} ${count === 1 ? "mes" : "meses"}`;
};

const baselineSubOf = (current: UberMonth, baseline: Baseline | null): string => {
  if (baseline === null) return "sin meses anteriores para comparar";
  if (current.partial) return "meses completos anteriores";
  if (baseline.average <= 0) return "sin gasto en los meses anteriores";
  const name = monthName(current.month);
  const change = percentChange(current.total, baseline.average);
  if (change > 0) return `${name} ${change}% arriba`;
  if (change < 0) return `${name} ${Math.abs(change)}% abajo`;
  return `${name} igual al promedio`;
};

const tripsSubOf = ({ trips, tripsAmount }: UberMonth): string =>
  (trips === 0 ? "sin viajes" : `${formatMoney(tripsAmount / trips, "ARS")} por viaje`);

const kpisOf = (months: UberMonth[], before: UberMonth[], current: UberMonth, movements: UberMovement[]): UberKpis => {
  const baseline = baselineOf(before);
  const hasEarlierTrips = movements.some(({ month, isRefund }) => !isRefund && month < current.month);
  const year = months.filter(({ month }) => month.slice(0, 4) === current.month.slice(0, 4) && month <= current.month);
  return {
    monthLabel: monthTitle(current.month),
    total: current.total,
    totalSub: totalSubOf(current, before.at(-1), hasEarlierTrips),
    baselineLabel: baselineLabelOf(baseline),
    baseline: baseline?.average ?? null,
    baselineSub: baselineSubOf(current, baseline),
    trips: current.trips,
    tripsSub: tripsSubOf(current),
    yearTotal: year.reduce((sum, { total }) => sum + total, 0),
    yearSub: uberTripsLabel(year.reduce((sum, { trips }) => sum + trips, 0)),
  };
};

const groupTitle = (statement: StatementDTO | undefined, cardLabel: string): string => {
  if (statement === undefined) return `Resumen ${cardLabel}`;
  if (statement.dueDate !== null) return `Resumen ${statement.cardLabel} · vence ${formatFullDate(statement.dueDate)}`;
  if (statement.closingDate !== null) return `Resumen ${statement.cardLabel} · cierra ${formatFullDate(statement.closingDate)}`;
  return `Resumen ${statement.cardLabel}`;
};

const sortDateOf = (statement: StatementDTO | undefined): string | null => statement?.dueDate ?? statement?.closingDate ?? null;

const byStatementDate = (a: string | null, b: string | null): number => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a.localeCompare(b);
};

const signedAmount = ({ amount, isRefund }: UberMovement): number => (isRefund ? -amount : amount);

const toRow = (movement: UberMovement): UberTripRow => ({
  id: movement.id,
  dayLabel: dayLabelOf(movement.date),
  description: movement.description,
  amount: signedAmount(movement),
});

const groupsOf = (movements: UberMovement[], statements: StatementDTO[], month: string): UberStatementGroup[] => {
  const byId = new Map(statements.map((statement) => [statement.id, statement]));
  const grouped = new Map<string, UberMovement[]>();
  for (const movement of movements.filter((item) => item.month === month)) {
    grouped.set(movement.statementId, [...(grouped.get(movement.statementId) ?? []), movement]);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => byStatementDate(sortDateOf(byId.get(a)), sortDateOf(byId.get(b))))
    .map(([key, items]) => ({
      key,
      title: groupTitle(byId.get(key), items[0].cardLabel),
      subtotal: items.reduce((sum, item) => sum + signedAmount(item), 0),
      rows: items.map(toRow),
    }));
};

const emptyMonth = (month: string): UberMonth => ({ month, total: 0, trips: 0, tripsAmount: 0, partial: false });

const emptyMessageOf = (current: UberMonth, groups: UberStatementGroup[]): string | null => {
  if (groups.length > 0) return null;
  const name = monthName(current.month);
  return current.partial ? `Todavía no hay viajes en ${name}.` : `No hubo viajes en ${name}.`;
};

export const uberMonthView = ({ months, movements, statements, selected }: UberMonthViewInput): UberMonthView => {
  const index = months.findIndex(({ month }) => month === selected);
  const current = months[index] ?? emptyMonth(selected);
  const groups = groupsOf(movements, statements, selected);
  return {
    month: selected,
    partial: current.partial,
    kpis: kpisOf(months, index >= 0 ? months.slice(0, index) : [], current, movements),
    listTitle: `Viajes de ${monthName(selected)}`,
    listCount: uberTripsLabel(current.trips),
    groups,
    emptyMessage: emptyMessageOf(current, groups),
  };
};
