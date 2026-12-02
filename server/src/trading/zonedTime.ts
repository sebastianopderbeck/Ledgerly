export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires";

const WALL_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
};

const wallFormatters = new Map<string, Intl.DateTimeFormat>();

const formatter = (timeZone: string): Intl.DateTimeFormat => {
  const cached = wallFormatters.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  wallFormatters.set(timeZone, created);
  return created;
};

const offsetMs = (at: Date, timeZone: string): number => {
  const parts = formatter(timeZone).formatToParts(at);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
};

export const wallTimeToUtc = (wall: string, timeZone: string): Date => {
  const match = WALL_PATTERN.exec(wall);
  if (!match) return new Date(Number.NaN);
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const naive = Date.UTC(year, month - 1, day, hour, minute, second);
  const rolledOver = new Date(naive).toISOString().slice(0, 19).replace("T", " ") !== wall;
  if (rolledOver) return new Date(Number.NaN);
  const firstGuess = naive - offsetMs(new Date(naive), timeZone);
  return new Date(naive - offsetMs(new Date(firstGuess), timeZone));
};

const argentinaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const argentinaDate = (at: Date): string => argentinaDateFormatter.format(at);

export const argentinaDayStart = (fecha: string): Date => wallTimeToUtc(`${fecha} 00:00:00`, AR_TIME_ZONE);
