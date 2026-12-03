import type { MonthlyArsDTO } from "@ledgerly/shared";
import { argentinaDate } from "./zonedTime.js";
import type { TradingCategory } from "./types.js";
import type { TradingEntryInput } from "./summary.js";

const USDT = "USDT";
const FLOW_CATEGORIES: TradingCategory[] = ["deposito", "retiro"];

const round2 = (value: number): number => Math.round(value * 100) / 100;

const flowsOf = (entries: TradingEntryInput[]): TradingEntryInput[] =>
  entries.filter(({ activo, categoria }) => activo === USDT && FLOW_CATEGORIES.includes(categoria));

const mepOn = (mep: Map<string, number>, fecha: string): number => {
  const valor = mep.get(fecha);
  if (valor === undefined) throw new Error(`Falta el MEP del ${fecha}`);
  return valor;
};

export const tradingFlowDates = (entries: TradingEntryInput[]): string[] =>
  [...new Set(flowsOf(entries).map(({ fecha }) => argentinaDate(fecha)))].sort();

export const monthlyTradingFlows = (entries: TradingEntryInput[], mep: Map<string, number>): MonthlyArsDTO[] => {
  const porMes = new Map<string, number>();
  flowsOf(entries).forEach(({ fecha, monto }) => {
    const dia = argentinaDate(fecha);
    const mes = dia.slice(0, 7);
    porMes.set(mes, (porMes.get(mes) ?? 0) + monto * mepOn(mep, dia));
  });
  return [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, ars]) => ({ mes, ars: round2(ars) }));
};
