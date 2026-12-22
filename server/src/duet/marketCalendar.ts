import type { InstrumentSource } from "@ledgerly/shared";
import { argentinaDate } from "../trading/zonedTime.js";
import { addDays } from "../stats/months.js";
import type { BymaSource } from "../fx/instrumentPrices.js";
import { argentinaTime, minutesOf } from "./argentinaClock.js";

export type Rueda = "si" | "no" | "sin-confirmar";

const HOLIDAYS_URL = "https://api.argentinadatos.com/v1/feriados";
const TOURISM_BRIDGE = "puente";
const LAST_DAY_OF_YEAR = "12-31";
const PRICE_DELAY_MINUTES = 20;
const WEEKEND = [0, 6];

const CLOSE_TIME: Record<BymaSource, string> = { bonos: "17:00", acciones: "18:00", cedears: "18:00" };

interface HolidayRow {
  fecha: string;
  tipo?: string;
}

export type Holidays = ReadonlySet<string> | null;

export const fetchMarketHolidays = async (year: string): Promise<Holidays> => {
  try {
    const res = await fetch(`${HOLIDAYS_URL}/${year}`);
    if (!res.ok) return null;
    const body = (await res.json()) as HolidayRow[] | null;
    if (!Array.isArray(body) || body.length === 0) return null;
    return new Set(body.filter(({ tipo }) => tipo !== TOURISM_BRIDGE).map(({ fecha }) => fecha));
  } catch {
    return null;
  }
};

const isWeekend = (fecha: string): boolean => WEEKEND.includes(new Date(`${fecha}T00:00:00Z`).getUTCDay());

export const ruedaOn = (fecha: string, holidays: Holidays): Rueda => {
  if (isWeekend(fecha) || fecha.endsWith(LAST_DAY_OF_YEAR) || holidays?.has(fecha)) return "no";
  return holidays ? "si" : "sin-confirmar";
};

export const lastRuedaUpTo = (fecha: string, holidays: Holidays): string =>
  ruedaOn(fecha, holidays) === "no" ? lastRuedaUpTo(addDays(fecha, -1), holidays) : fecha;

export const isClosingPrice = (fuente: InstrumentSource, fecha: string, tomado: Date): boolean => {
  if (fuente === "cripto") return false;
  const dia = argentinaDate(tomado);
  if (fecha !== dia) return fecha < dia;
  return minutesOf(argentinaTime(tomado)) >= minutesOf(CLOSE_TIME[fuente]) + PRICE_DELAY_MINUTES;
};
