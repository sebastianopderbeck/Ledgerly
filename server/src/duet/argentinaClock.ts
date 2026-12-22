import { AR_TIME_ZONE, argentinaDate } from "../trading/zonedTime.js";

const AR_OFFSET = "-03:00";

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: AR_TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export const argentinaTime = (at: Date): string => timeFormatter.format(at).slice(0, 5);

export const argentinaIso = (at: Date): string => `${argentinaDate(at)}T${timeFormatter.format(at)}${AR_OFFSET}`;

export const minutesOf = (time: string): number => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};
