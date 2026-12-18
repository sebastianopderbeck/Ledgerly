import { holdingOn, INSTRUMENT_NATIVE_CURRENCY, INSTRUMENT_PRICE_UNIT } from "@ledgerly/shared";
import type { AssetValuationDTO, InstrumentAsset, InstrumentLastPrice } from "@ledgerly/shared";
import { daysBetween, lastDayOfMonth, monthOf, monthRange } from "./months.js";

export const PRICE_MAX_AGE_DAYS = 7;

export interface DailyClose {
  fecha: string;
  cierre: number;
}

export interface InstrumentValuationInput {
  asset: InstrumentAsset;
  cierres: DailyClose[];
  mep: Map<string, number>;
  hoy: string;
  precioActual: number | null;
}

export interface InstrumentValuationResult {
  valuaciones: AssetValuationDTO[];
  ultimoPrecio: InstrumentLastPrice | null;
}

const toCents = (value: number): number => Math.round(value * 100) / 100;

const monthEnds = (desde: string, hoy: string): string[] =>
  monthRange(monthOf(desde), monthOf(hoy)).map(lastDayOfMonth).filter((end) => end > desde && end <= hoy);

export const valuationDates = ({ instrumento, movimientos }: InstrumentAsset, hoy: string): string[] => {
  const { desde } = instrumento;
  const movementDates = movimientos.map(({ fecha }) => fecha).filter((fecha) => fecha >= desde);
  return [...new Set([desde, ...movementDates, ...monthEnds(desde, hoy), hoy])].sort();
};

export const closeOn = (cierres: DailyClose[], fecha: string): DailyClose | null => {
  const last = cierres.filter((cierre) => cierre.fecha <= fecha).reduce<DailyClose | null>(
    (latest, cierre) => (latest === null || cierre.fecha > latest.fecha ? cierre : latest),
    null,
  );
  return last !== null && daysBetween(last.fecha, fecha) <= PRICE_MAX_AGE_DAYS ? last : null;
};

export const mergeCloses = (remote: DailyClose[], own: DailyClose[]): DailyClose[] => {
  const remoteDates = new Set(remote.map(({ fecha }) => fecha));
  return [...remote, ...own.filter(({ fecha }) => !remoteDates.has(fecha))]
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
};

export const needsMep = ({ moneda, instrumento }: InstrumentAsset): boolean =>
  moneda !== INSTRUMENT_NATIVE_CURRENCY[instrumento.fuente];

const convert = (price: number, asset: InstrumentAsset, rate: number | undefined): number | null => {
  if (!needsMep(asset)) return price;
  if (rate === undefined) return null;
  return asset.moneda === "USD" ? price / rate : price * rate;
};

export function instrumentValuations({ asset, cierres, mep, hoy, precioActual }: InstrumentValuationInput): InstrumentValuationResult {
  const unit = INSTRUMENT_PRICE_UNIT[asset.instrumento.fuente];
  const valuaciones: AssetValuationDTO[] = [];
  let ultimoPrecio: InstrumentLastPrice | null = null;

  for (const fecha of valuationDates(asset, hoy)) {
    const live = fecha === hoy && precioActual !== null ? { fecha: hoy, cierre: precioActual } : null;
    const close = live ?? closeOn(cierres, fecha);
    if (close === null) continue;
    const precio = convert(close.cierre, asset, mep.get(fecha));
    if (precio === null) continue;
    valuaciones.push({ fecha, monto: toCents((holdingOn(asset, fecha) * precio) / unit) });
    ultimoPrecio = { fecha: close.fecha, precio };
  }

  return { valuaciones, ultimoPrecio };
}
