import type { InstrumentSource } from "@ledgerly/shared";
import { argentinaDate } from "../trading/zonedTime.js";
import { liveCloseDate } from "../fx/liveCloseDate.js";
import type { BymaQuotes } from "../fx/instrumentPrices.js";
import { closeOn, type DailyClose } from "../stats/instrumentValuations.js";
import { addDays, addMonthsClamped } from "../stats/months.js";
import { argentinaTime } from "./argentinaClock.js";
import { isClosingPrice, lastRuedaUpTo, ruedaOn, type Holidays } from "./marketCalendar.js";

const WEEK_DAYS = 7;

export interface PriceMoves {
  precio: { fecha: string; hora: string | null; esCierre: boolean; viejo: boolean };
  variacion: { dia: number | null; semana: number | null; mes: number | null };
  cierres: DailyClose[];
}

export interface PriceMovesInput {
  fuente: InstrumentSource;
  ticker: string;
  cierres: DailyClose[];
  quotes: BymaQuotes | null;
  holidays: Holidays;
  at: Date;
}

export const toPercent = (ratio: number): number => Math.round(ratio * 10_000) / 100 || 0;

const byFecha = (a: DailyClose, b: DailyClose): number => a.fecha.localeCompare(b.fecha);

const liveClose = ({ fuente, ticker, quotes, holidays }: PriceMovesInput): DailyClose | null => {
  const quote = quotes?.cotizaciones.get(ticker);
  if (fuente === "cripto" || !quotes || !quote?.operado) return null;
  const fecha = liveCloseDate(quotes.tomado);
  return ruedaOn(fecha, holidays) === "no" ? null : { fecha, cierre: quote.precio };
};

const change = (last: DailyClose, base: DailyClose | null): number | null =>
  base === null ? null : toPercent(last.cierre / base.cierre - 1);

const priceDetail = (
  { fuente, quotes, holidays, at }: PriceMovesInput, last: DailyClose, live: DailyClose | null,
): PriceMoves["precio"] => {
  if (fuente === "cripto") {
    const viejo = last.fecha < at.toISOString().slice(0, 10);
    return { fecha: viejo ? last.fecha : argentinaDate(at), hora: viejo ? null : argentinaTime(at), esCierre: false, viejo };
  }
  const tomado = live && quotes ? quotes.tomado : at;
  return {
    fecha: last.fecha,
    hora: live && last.fecha === argentinaDate(tomado) ? argentinaTime(tomado) : null,
    esCierre: isClosingPrice(fuente, last.fecha, tomado),
    viejo: last.fecha < lastRuedaUpTo(liveCloseDate(at), holidays),
  };
};

export const priceMoves = (input: PriceMovesInput): PriceMoves | null => {
  const live = liveClose(input);
  const history = [...input.cierres].sort(byFecha);
  const cierres = live ? [...history.filter(({ fecha }) => fecha < live.fecha), live] : history;
  const last = cierres.at(-1);
  if (!last) return null;
  const previous = cierres.slice(0, -1);
  return {
    precio: priceDetail(input, last, live),
    variacion: {
      dia: change(last, closeOn(previous, last.fecha)),
      semana: change(last, closeOn(previous, addDays(last.fecha, -WEEK_DAYS))),
      mes: change(last, closeOn(previous, addMonthsClamped(last.fecha, -1))),
    },
    cierres,
  };
};
