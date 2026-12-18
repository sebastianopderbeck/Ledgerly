import { AR_TIME_ZONE, argentinaDate } from "../trading/zonedTime.js";
import { addDays } from "../stats/months.js";

export const BYMA_OPEN_HOUR = 11;

const SATURDAY = 6;
const SUNDAY = 0;
const MONDAY = 1;

const argentinaHourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: AR_TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
});

const argentinaHour = (at: Date): number => Number(argentinaHourFormatter.format(at));

const weekdayOf = (fecha: string): number => new Date(`${fecha}T00:00:00Z`).getUTCDay();

const daysBackFrom = (weekday: number, beforeOpen: boolean): number => {
  if (weekday === SATURDAY) return 1;
  if (weekday === SUNDAY) return 2;
  if (!beforeOpen) return 0;
  return weekday === MONDAY ? 3 : 1;
};

export const liveCloseDate = (at: Date): string => {
  const fecha = argentinaDate(at);
  return addDays(fecha, -daysBackFrom(weekdayOf(fecha), argentinaHour(at) < BYMA_OPEN_HOUR));
};
