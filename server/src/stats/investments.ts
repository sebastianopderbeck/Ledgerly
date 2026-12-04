import type {
  AssetValuationDTO, Currency, InvestmentAlert, InvestmentBridge, InvestmentClass, InvestmentClassBridge,
  InvestmentMovementDTO, InvestmentWarning, InvestmentsDTO, ManualAssetDTO, Money,
} from "@ledgerly/shared";
import { isInstrumentAsset } from "@ledgerly/shared";
import type { SeriePoint } from "../fx/macroSources.js";
import { daysBetween, monthOf } from "./months.js";

export const VALOR_VIEJO_DIAS = 30;
export const VALOR_VIEJO_INSTRUMENTO_DIAS = 7;

const CLASS_ORDER: Array<InvestmentClass | null> = ["bonos", "acciones", "cripto", null];

const ZERO: Money = { ars: 0, usd: 0 };

interface AssetWindow {
  asset: ManualAssetDTO;
  inicio: AssetValuationDTO | null;
  hoy: AssetValuationDTO;
  puente: InvestmentMovementDTO[];
  sinValuar: InvestmentMovementDTO[];
}

const byFecha = <T extends { fecha: string }>(a: T, b: T): number => a.fecha.localeCompare(b.fecha);

const add = (a: Money, b: Money): Money => ({ ars: a.ars + b.ars, usd: a.usd + b.usd });

const sub = (a: Money, b: Money): Money => ({ ars: a.ars - b.ars, usd: a.usd - b.usd });

const sum = (values: Money[]): Money => values.reduce(add, ZERO);

const ratio = (num: number, den: number): number | null => (den > 0 ? num / den : null);

const rateOn = (fecha: string, mep: Map<string, number>): number => {
  const valor = mep.get(fecha);
  if (valor === undefined) throw new Error(`Falta el MEP del ${fecha}`);
  return valor;
};

const toMoney = (monto: number, moneda: Currency, fecha: string, mep: Map<string, number>): Money => {
  const rate = rateOn(fecha, mep);
  return moneda === "USD" ? { ars: monto * rate, usd: monto } : { ars: monto, usd: monto / rate };
};

export const investmentAssets = (assets: ManualAssetDTO[]): ManualAssetDTO[] =>
  assets.filter((asset) => asset.tipo === "inversion");

export function firstInvestmentDate(assets: ManualAssetDTO[]): string | null {
  const fechas = assets.flatMap(({ valuaciones, movimientos }) => [...valuaciones, ...movimientos].map(({ fecha }) => fecha));
  if (fechas.length === 0) return null;
  return fechas.reduce((oldest, fecha) => (fecha < oldest ? fecha : oldest));
}

const lastUpTo = (valuaciones: AssetValuationDTO[], corte: string): AssetValuationDTO | null =>
  valuaciones.filter(({ fecha }) => fecha <= corte).at(-1) ?? null;

const openingOf = (asset: ManualAssetDTO, valuaciones: AssetValuationDTO[], desde: string): AssetValuationDTO | null => {
  const previa = lastUpTo(valuaciones, desde);
  if (previa) return previa;
  const primera = valuaciones.find(({ fecha }) => fecha > desde);
  if (!primera) return null;
  const huboMovimientos = asset.movimientos.some(({ fecha }) => fecha >= desde && fecha <= primera.fecha);
  return huboMovimientos ? null : primera;
};

const windowOf = (asset: ManualAssetDTO, desde: string, hasta: string): AssetWindow | null => {
  const valuaciones = [...asset.valuaciones].sort(byFecha);
  const hoy = lastUpTo(valuaciones, hasta);
  if (!hoy) return null;
  const inicio = openingOf(asset, valuaciones, desde);
  const enPeriodo = asset.movimientos
    .filter(({ fecha }) => (inicio ? fecha > inicio.fecha : fecha >= desde) && fecha <= hasta)
    .sort(byFecha);
  return {
    asset,
    inicio,
    hoy,
    puente: enPeriodo.filter(({ fecha }) => fecha <= hoy.fecha),
    sinValuar: enPeriodo.filter(({ fecha }) => fecha > hoy.fecha),
  };
};

const movementMoney = (window: AssetWindow, movimiento: InvestmentMovementDTO, mep: Map<string, number>): Money =>
  toMoney(movimiento.monto, window.asset.moneda, movimiento.fecha, mep);

const signed = (movimiento: InvestmentMovementDTO, money: Money): Money =>
  (movimiento.tipo === "aporte" ? money : sub(ZERO, money));

const totalOf = (windows: AssetWindow[], tipo: InvestmentMovementDTO["tipo"], mep: Map<string, number>): Money =>
  sum(windows.flatMap((window) => window.puente
    .filter((movimiento) => movimiento.tipo === tipo)
    .map((movimiento) => movementMoney(window, movimiento, mep))));

const unvaluedOf = (windows: AssetWindow[], mep: Map<string, number>): Money =>
  sum(windows.flatMap((window) => window.sinValuar.map((movimiento) => signed(movimiento, movementMoney(window, movimiento, mep)))));

const monthlyOf = (windows: AssetWindow[], mep: Map<string, number>): InvestmentBridge["aportesPorMes"] => {
  const porMes = new Map<string, number>();
  windows.forEach((window) => [...window.puente, ...window.sinValuar].forEach((movimiento) => {
    const mes = monthOf(movimiento.fecha);
    porMes.set(mes, (porMes.get(mes) ?? 0) + signed(movimiento, movementMoney(window, movimiento, mep)).ars);
  }));
  return [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, ars]) => ({ mes, ars }));
};

const staleDateOf = (window: AssetWindow): { fecha: string; limite: number } =>
  isInstrumentAsset(window.asset)
    ? { fecha: window.asset.instrumento.ultimoPrecio?.fecha ?? window.hoy.fecha, limite: VALOR_VIEJO_INSTRUMENTO_DIAS }
    : { fecha: window.hoy.fecha, limite: VALOR_VIEJO_DIAS };

const alertsOf = (window: AssetWindow, hasta: string, mep: Map<string, number>): InvestmentAlert[] => {
  const sinValuar = unvaluedOf([window], mep);
  const { fecha, limite } = staleDateOf(window);
  const alerta = (aviso: InvestmentWarning, hoyFecha: string): InvestmentAlert =>
    ({ aviso, activoId: window.asset.id, hoyFecha, sinValuar });
  return [
    ...(window.sinValuar.length > 0 ? [alerta("aportes_sin_valor", window.hoy.fecha)] : []),
    ...(daysBetween(fecha, hasta) > limite ? [alerta("valor_viejo", fecha)] : []),
    ...(isInstrumentAsset(window.asset) && window.asset.instrumento.pendiente ? [alerta("precio_pendiente", window.hoy.fecha)] : []),
  ];
};

const alertsOfAll = (windows: AssetWindow[], hasta: string, mep: Map<string, number>): InvestmentAlert[] =>
  windows.flatMap((window) => alertsOf(window, hasta, mep));

const warningsOf = (alertas: InvestmentAlert[]): InvestmentWarning[] => [...new Set(alertas.map(({ aviso }) => aviso))];

const extremeDate = (fechas: string[], pick: (a: string, b: string) => boolean): string | null =>
  (fechas.length === 0 ? null : fechas.reduce((best, fecha) => (pick(fecha, best) ? fecha : best)));

const bridgeOf = (windows: AssetWindow[], hasta: string, mep: Map<string, number>): InvestmentBridge => {
  const inicio = sum(windows.map((window) => (window.inicio
    ? toMoney(window.inicio.monto, window.asset.moneda, window.inicio.fecha, mep)
    : ZERO)));
  const hoy = sum(windows.map((window) => toMoney(window.hoy.monto, window.asset.moneda, window.hoy.fecha, mep)));
  const aportes = totalOf(windows, "aporte", mep);
  const retiros = totalOf(windows, "retiro", mep);
  const aporteNeto = sub(aportes, retiros);
  const ganancia = sub(sub(hoy, inicio), aporteNeto);
  const base = add(inicio, aporteNeto);
  const sinValuar = unvaluedOf(windows, mep);
  return {
    inicio,
    inicioFecha: extremeDate(windows.flatMap((window) => (window.inicio ? [window.inicio.fecha] : [])), (a, b) => a < b),
    aportes,
    retiros,
    aporteNeto,
    hoy,
    hoyFecha: extremeDate(windows.map((window) => window.hoy.fecha), (a, b) => a > b),
    ganancia,
    rendimiento: { ars: ratio(ganancia.ars, base.ars), usd: ratio(ganancia.usd, base.usd) },
    sinValuar,
    aportesPorMes: monthlyOf(windows, mep),
    avisos: warningsOf(alertsOfAll(windows, hasta, mep)),
  };
};

const classBridges = (windows: AssetWindow[], hasta: string, mep: Map<string, number>): InvestmentClassBridge[] =>
  CLASS_ORDER.flatMap((clase) => {
    const deLaClase = windows.filter((window) => window.asset.clase === clase);
    if (deLaClase.length === 0) return [];
    return [{
      ...bridgeOf(deLaClase, hasta, mep),
      clase,
      activoIds: deLaClase.map((window) => window.asset.id),
      alertas: alertsOfAll(deLaClase, hasta, mep),
    }];
  });

const windowsOf = (assets: ManualAssetDTO[], desde: string, hasta: string): AssetWindow[] =>
  (desde > hasta ? [] : investmentAssets(assets)).flatMap((asset) => {
    const window = windowOf(asset, desde, hasta);
    return window ? [window] : [];
  });

export function investmentRateDates(assets: ManualAssetDTO[], desde: string, hasta: string): string[] {
  const fechas = windowsOf(assets, desde, hasta).flatMap((window) => [
    ...(window.inicio ? [window.inicio.fecha] : []),
    window.hoy.fecha,
    ...window.puente.map(({ fecha }) => fecha),
    ...window.sinValuar.map(({ fecha }) => fecha),
  ]);
  return [...new Set([...fechas, hasta])].sort();
}

export function buildInvestments(
  assets: ManualAssetDTO[],
  desde: string,
  hasta: string,
  mep: Map<string, number>,
  mepHasta: SeriePoint,
): InvestmentsDTO {
  const windows = windowsOf(assets, desde, hasta);
  return {
    desde,
    hasta,
    mep: mepHasta,
    total: bridgeOf(windows, hasta, mep),
    clases: classBridges(windows, hasta, mep),
    activos: investmentAssets(assets),
  };
}
