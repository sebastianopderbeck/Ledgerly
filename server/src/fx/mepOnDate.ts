import type { SeriePoint } from "./macroSources.js";
import { fetchMepRate } from "./dollarRate.js";
import { createRateResolver } from "./rateCache.js";
import { pointOnDate } from "../stats/rateOnDate.js";
import { daysBetween } from "../stats/months.js";

export const MEP_FRESHNESS_DAYS = 3;

export type MepResolver = (fecha: string) => Promise<SeriePoint | null>;

export function createMepResolver(
  serie: SeriePoint[],
  fetchRate: (fecha: string) => Promise<number | null> = fetchMepRate,
): MepResolver {
  const live = createRateResolver(fetchRate);
  return async (fecha) => {
    const punto = pointOnDate(fecha, serie);
    if (punto && daysBetween(punto.fecha, fecha) <= MEP_FRESHNESS_DAYS) return punto;
    const valor = await live(fecha);
    return valor === null ? null : { fecha, valor };
  };
}
