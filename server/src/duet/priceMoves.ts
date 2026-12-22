import type { InstrumentSource } from "@ledgerly/shared";
import { argentinaDate } from "../trading/zonedTime.js";
import type { BymaQuotes } from "../fx/instrumentPrices.js";
import { closeOn, type DailyClose } from "../stats/instrumentValuations.js";
import { addDays, addMonthsClamped } from "../stats/months.js";
import { argentinaTime, minutesOf } from "./argentinaClock.js";
import { ruedaBefore, ruedaOn, type Holidays } from "./marketCalendar.js";

const WEEK_DAYS = 7;
const RELIABLE_TODAY_FROM = "10:50";

export interface PriceMoves {
  precio: { fecha: string; hora: string | null; viejo: boolean };
  variacion: { dia: number | null; semana: number | null; mes: number | null };
  hoyVa: { porcentaje: number; hora: string } | null;
  cierres: DailyClose[];
}

export interface PriceMovesInput {
  fuente: InstrumentSource;
  ticker: string;
  cierres: DailyClose[];
  quotes: BymaQuotes | null;
  cambio24h: number | null;
  holidays: Holidays;
  at: Date;
}

export const toPercent = (ratio: number): number => Math.round(ratio * 10_000) / 100 || 0;

const byFecha = (a: DailyClose, b: DailyClose): number => a.fecha.localeCompare(b.fecha);

const change = (last: DailyClose, base: DailyClose | null): number | null =>
  base === null ? null : toPercent(last.cierre / base.cierre - 1);

const longChanges = (last: DailyClose, previous: DailyClose[]): Pick<PriceMoves["variacion"], "semana" | "mes"> => ({
  semana: change(last, closeOn(previous, addDays(last.fecha, -WEEK_DAYS))),
  mes: change(last, closeOn(previous, addMonthsClamped(last.fecha, -1))),
});

const todayMove = ({ ticker, quotes, holidays, at }: PriceMovesInput, last: DailyClose): PriceMoves["hoyVa"] => {
  const quote = quotes?.cotizaciones.get(ticker);
  if (!quotes || !quote?.operado) return null;
  const hoy = argentinaDate(at);
  const hora = argentinaTime(quotes.tomado);
  const isToday = argentinaDate(quotes.tomado) === hoy && ruedaOn(hoy, holidays) !== "no";
  if (!isToday || minutesOf(hora) < minutesOf(RELIABLE_TODAY_FROM)) return null;
  return { porcentaje: toPercent(quote.precio / last.cierre - 1), hora };
};

const bymaMoves = (input: PriceMovesInput): PriceMoves | null => {
  const { holidays, at } = input;
  const hoy = argentinaDate(at);
  const cierres = input.cierres.filter(({ fecha }) => fecha < hoy && ruedaOn(fecha, holidays) !== "no").sort(byFecha);
  const last = cierres.at(-1);
  if (!last) return null;
  const previous = cierres.slice(0, -1);
  const viejo = last.fecha < ruedaBefore(hoy, holidays);
  return {
    precio: { fecha: last.fecha, hora: null, viejo },
    variacion: { dia: change(last, closeOn(previous, last.fecha)), ...longChanges(last, previous) },
    hoyVa: viejo ? null : todayMove(input, last),
    cierres,
  };
};

const cryptoMoves = ({ cierres: velas, cambio24h, at }: PriceMovesInput): PriceMoves | null => {
  const cierres = [...velas].sort(byFecha);
  const last = cierres.at(-1);
  if (!last) return null;
  const viejo = last.fecha < at.toISOString().slice(0, 10);
  return {
    precio: { fecha: viejo ? last.fecha : argentinaDate(at), hora: viejo ? null : argentinaTime(at), viejo },
    variacion: { dia: cambio24h === null ? null : toPercent(cambio24h), ...longChanges(last, cierres.slice(0, -1)) },
    hoyVa: null,
    cierres,
  };
};

export const priceMoves = (input: PriceMovesInput): PriceMoves | null =>
  input.fuente === "cripto" ? cryptoMoves(input) : bymaMoves(input);
