import {
  INVESTMENT_CLASS_LABELS, type CashFlowMonthDTO, type Currency, type InflationRateDTO, type InvestmentAlert,
  type InvestmentBridge, type InvestmentClass, type ManualAssetDTO, type Money, type MonthlyArsDTO,
} from "@ledgerly/shared";
import { yearsOf, type YearSelection } from "./filters/globalFilters.js";
import { formatMoney, formatPercent, formatSignedPercent } from "./format.js";
import { formatDayOfMonthLong, formatMonthYear, monthOf } from "./isoDate.js";

export interface InvestmentPeriod {
  desde: string | undefined;
  hasta: string;
}

export interface FundingSummary {
  ingresos: number;
  tarjetas: number;
  hipoteca: number;
  otros: number;
  volvioDelTrading: number;
  libre: number;
  cartera: number;
  trading: number;
  invertido: number;
  porcentaje: number | null;
  sinInvertir: number;
  excedente: number;
  meses: number;
  notas: string[];
}

export interface FundingRow {
  label: string;
  value: string;
  total: boolean;
}

export type FundingSegmentId = "cartera" | "trading" | "sinInvertir";

export interface FundingSegment {
  id: FundingSegmentId;
  label: string;
  valor: number;
  color: string;
}

export type BridgeStepName = "Inicio" | "Aportes" | "Rendimiento" | "Hoy";

export interface BridgeStep {
  paso: BridgeStepName;
  base: number;
  valor: number;
  negativo: boolean;
}

export type GainColor = "success" | "error";

export const OTHER_CLASS_LABEL = "Otras";

const COMPACT_STEP_LABELS: Partial<Record<BridgeStepName, string>> = { Rendimiento: "Rend." };

export const bridgeStepLabel = (paso: BridgeStepName, compact: boolean): string =>
  (compact ? COMPACT_STEP_LABELS[paso] ?? paso : paso);

export const CLASS_COLOR_SLOT: Record<InvestmentClass, number> = { acciones: 0, bonos: 1, cripto: 3 };

const yearOf = (fecha: string): string => fecha.slice(0, 4);

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const joinSpanish = (items: string[]): string =>
  (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`);

const earliest = (a: string, b: string): string => (a < b ? a : b);

export function investmentPeriod(selection: YearSelection, today: string): InvestmentPeriod {
  if (selection.kind === "all") return { desde: undefined, hasta: today };
  const years = [...selection.years].sort();
  return { desde: `${years[0]}-01-01`, hasta: earliest(`${years[years.length - 1]}-12-31`, today) };
}

export function yearStartOf(selection: YearSelection, today: string): string {
  const year = selection.kind === "all" ? yearOf(today) : [...selection.years].sort().at(-1) ?? yearOf(today);
  return `${year}-01-01`;
}

export const classLabel = (clase: InvestmentClass | null): string =>
  (clase === null ? OTHER_CLASS_LABEL : INVESTMENT_CLASS_LABELS[clase]);

export const gainColor = (ganancia: number): GainColor => (ganancia < 0 ? "error" : "success");

const monthNote = ({ mes, estado, faltantes }: CashFlowMonthDTO): string[] => {
  if (estado === "incompleto") return [`Sin ${formatMonthYear(mes)}: falta ${joinSpanish(faltantes.map(lowerFirst))}`];
  if (estado === "en_curso") return [`Sin ${formatMonthYear(mes)}: todavía no cerró`];
  return [];
};

const inMonths = (porMes: MonthlyArsDTO[], meses: Set<string>): number =>
  sum(porMes.filter(({ mes }) => meses.has(mes)).map(({ ars }) => ars));

export function fundingSummary(
  meses: CashFlowMonthDTO[],
  desde: string,
  hasta: string,
  aportesPorMes: MonthlyArsDTO[],
  tradingPorMes: MonthlyArsDTO[],
): FundingSummary {
  const enPeriodo = meses
    .filter(({ mes }) => mes >= monthOf(desde) && mes <= monthOf(hasta))
    .sort((a, b) => a.mes.localeCompare(b.mes));
  const completos = enPeriodo.filter(({ estado }) => estado === "completo");
  const mesesCompletos = new Set(completos.map(({ mes }) => mes));
  const tradingNeto = inMonths(tradingPorMes, mesesCompletos);
  const volvioDelTrading = Math.max(-tradingNeto, 0);
  const trading = Math.max(tradingNeto, 0);
  const libre = sum(completos.map(({ margen }) => margen ?? 0)) + volvioDelTrading;
  const cartera = inMonths(aportesPorMes, mesesCompletos);
  const invertido = cartera + trading;
  const libreDisponible = Math.max(libre, 0);
  const aportado = Math.max(invertido, 0);
  return {
    ingresos: sum(completos.map(({ ingreso }) => ingreso ?? 0)),
    tarjetas: sum(completos.map(({ tarjetas }) => tarjetas)),
    hipoteca: sum(completos.map(({ hipoteca }) => hipoteca)),
    otros: sum(completos.map(({ auto, servicios, suscripciones }) => auto + servicios + suscripciones)),
    volvioDelTrading,
    libre,
    cartera,
    trading,
    invertido,
    porcentaje: libre > 0 ? invertido / libre : null,
    sinInvertir: Math.max(libreDisponible - aportado, 0),
    excedente: Math.max(aportado - libreDisponible, 0),
    meses: completos.length,
    notas: enPeriodo.flatMap(monthNote),
  };
}

const ars = (value: number): string => formatMoney(value, "ARS");

export function fundingRows({ ingresos, tarjetas, hipoteca, otros, volvioDelTrading, libre }: FundingSummary): FundingRow[] {
  const fromTrading: FundingRow[] = volvioDelTrading > 0
    ? [{ label: "Volvió del trading", value: `+ ${ars(volvioDelTrading)}`, total: false }]
    : [];
  return [
    { label: "Ingresos", value: ars(ingresos), total: false },
    { label: "Tarjetas de crédito", value: `− ${ars(tarjetas)}`, total: false },
    { label: "Crédito hipotecario", value: `− ${ars(hipoteca)}`, total: false },
    { label: "Auto, servicios y suscripciones", value: `− ${ars(otros)}`, total: false },
    ...fromTrading,
    { label: "Te quedó libre", value: ars(libre), total: true },
  ];
}

export function fundingBarSegments({ cartera, trading, sinInvertir }: FundingSummary): FundingSegment[] {
  const tradingSegment: FundingSegment[] = trading > 0
    ? [{ id: "trading", label: "Al trading", valor: trading, color: "secondary.main" }]
    : [];
  return [
    { id: "cartera", label: "A la cartera", valor: Math.max(cartera, 0), color: "primary.main" },
    ...tradingSegment,
    { id: "sinInvertir", label: "Quedó en la cuenta o se gastó fuera de lo registrado", valor: sinInvertir, color: "action.disabled" },
  ];
}

export function periodInflation(inflation: InflationRateDTO[], desde: string, hasta: string): number | null {
  const meses = inflation.filter(({ periodo }) => periodo >= monthOf(desde) && periodo <= monthOf(hasta));
  if (meses.length === 0) return null;
  const factor = meses.reduce((total, { variacionMensual }) => total * (1 + variacionMensual / 100), 1);
  return (factor - 1) * 100;
}

export const amountIn = (money: Money, currency: Currency): number => (currency === "USD" ? money.usd : money.ars);


export const otherCurrency = (currency: Currency): Currency => (currency === "USD" ? "ARS" : "USD");

export const rendimientoLabel = (rendimiento: number | null): string =>
  (rendimiento === null ? "—" : formatSignedPercent(rendimiento * 100));

export function gainSubtitle(
  rendimiento: InvestmentBridge["rendimiento"],
  currency: Currency,
  inflacion: number | null,
): string {
  const base = rendimientoLabel(currency === "USD" ? rendimiento.usd : rendimiento.ars);
  return currency === "ARS" && inflacion !== null ? `${base} · IPC del período ${formatPercent(inflacion)}` : base;
}

const step = (paso: BridgeStepName, desde: number, delta: number): BridgeStep => ({
  paso,
  base: delta < 0 ? desde + delta : desde,
  valor: Math.abs(delta),
  negativo: delta < 0,
});

export function bridgeSteps(bridge: InvestmentBridge, currency: Currency): BridgeStep[] {
  const inicio = amountIn(bridge.inicio, currency);
  const aporteNeto = amountIn(bridge.aporteNeto, currency);
  return [
    step("Inicio", 0, inicio),
    step("Aportes", inicio, aporteNeto),
    step("Rendimiento", inicio + aporteNeto, amountIn(bridge.ganancia, currency)),
    step("Hoy", 0, amountIn(bridge.hoy, currency)),
  ];
}

export function alertLabel(alerta: InvestmentAlert, nombre: string | null, currency: Currency): string {
  const prefijo = nombre ? `${nombre}: ` : "";
  if (alerta.aviso === "aportes_sin_valor") return `${prefijo}+ ${formatMoney(amountIn(alerta.sinValuar, currency), currency)} sin valuar`;
  if (alerta.aviso === "precio_pendiente") {
    const text = "falta actualizar el precio; el último cambio todavía no está en el valor";
    return nombre ? `${prefijo}${text}` : `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  }
  const fecha = formatDayOfMonthLong(alerta.hoyFecha);
  return nombre ? `${prefijo}último valor ${fecha}` : `Último valor: ${fecha}`;
}

export function startDateLabel(inicioFecha: string | null, desde: string): string {
  if (inicioFecha === null) return "";
  const year = yearOf(inicioFecha);
  const suffix = year === yearOf(desde) ? "" : ` de ${year}`;
  return `al ${formatDayOfMonthLong(inicioFecha)}${suffix}`;
}

export const investmentYears = (assets: ManualAssetDTO[]): string[] =>
  yearsOf(assets.flatMap(({ valuaciones, movimientos }) => [...valuaciones, ...movimientos].map(({ fecha }) => fecha)));
