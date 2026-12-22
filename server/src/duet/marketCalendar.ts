import { addDays } from "../stats/months.js";

export type Rueda = "si" | "no" | "sin-confirmar";

const HOLIDAYS_URL = "https://api.argentinadatos.com/v1/feriados";
const TOURISM_BRIDGE = "puente";
const LAST_DAY_OF_YEAR = "12-31";
const LOOKBACK_DAYS = 45;
const WEEKEND = [0, 6];

interface HolidayRow {
  fecha: string;
  tipo?: string;
}

export type Holidays = ReadonlySet<string> | null;

const fetchYear = async (year: string): Promise<string[] | null> => {
  try {
    const res = await fetch(`${HOLIDAYS_URL}/${year}`);
    if (!res.ok) return null;
    const body = (await res.json()) as HolidayRow[] | null;
    if (!Array.isArray(body) || body.length === 0) return null;
    return body.filter(({ tipo }) => tipo !== TOURISM_BRIDGE).map(({ fecha }) => fecha);
  } catch {
    return null;
  }
};

export const fetchMarketHolidays = async (hoy: string): Promise<Holidays> => {
  const years = [...new Set([addDays(hoy, -LOOKBACK_DAYS), hoy].map((fecha) => fecha.slice(0, 4)))];
  const holidays = await Promise.all(years.map(fetchYear));
  return holidays.includes(null) ? null : new Set(holidays.flatMap((fechas) => fechas ?? []));
};

const isWeekend = (fecha: string): boolean => WEEKEND.includes(new Date(`${fecha}T00:00:00Z`).getUTCDay());

export const ruedaOn = (fecha: string, holidays: Holidays): Rueda => {
  if (isWeekend(fecha) || fecha.endsWith(LAST_DAY_OF_YEAR) || holidays?.has(fecha)) return "no";
  return holidays ? "si" : "sin-confirmar";
};

export const ruedaBefore = (fecha: string, holidays: Holidays): string => {
  const previous = addDays(fecha, -1);
  return ruedaOn(previous, holidays) === "no" ? ruedaBefore(previous, holidays) : previous;
};
