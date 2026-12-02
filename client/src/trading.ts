import type { TradeDTO, TradeState, TradingDTO } from "@ledgerly/shared";
import { yearsLabel, type YearSelection } from "./filters/globalFilters.js";
import { formatPercent, formatSignedUsdt, formatSignedUsdtCompact, formatUsdt } from "./format.js";
import { formatDayMonth } from "./isoDate.js";

export interface TradingVerdict {
  texto: string;
  monto: string | null;
  tono: "success" | "error" | "neutral";
}

export type TradingBarKind = "copy" | "suma" | "resta" | "total";

export interface TradingBar {
  paso: string;
  valor: number;
  base: number;
  positivo: number;
  negativo: number;
  tipo: TradingBarKind;
}

export interface TradeStateStyle {
  label: string;
  color: "success" | "error";
  variant: "outlined" | "filled";
}

export const MONEY_EPSILON = 0.005;
export const TRADING_RECENT_COUNT = 8;

export const TRADING_INTRO = "Si el trading te da o te saca plata, con lo que importaste del exchange.";
export const TRADING_EMPTY_TEXT =
  "Todavía no importaste movimientos de trading. Subí el export del exchange (el zip o todos los CSV juntos) en Importar.";
export const TRADING_COPY_NOTE =
  "El copy trading suma en el resultado pero no aparece acá: el export no trae cada operación del copy.";
export const TRADING_FOOTNOTE =
  "Montos en USDT. El copy trading se calcula como lo que falta para cerrar la cuenta: si todavía tenés plata en el copy, el resultado real es mejor. \"Queda\" es el saldo de las cuentas del export, sin posiciones abiertas.";

const COPY_BAR_LABEL = "Copy trading (sin detalle)";

export const TRADE_STATES = new Map<TradeState, TradeStateStyle>([
  ["ganado", { label: "Ganado", color: "success", variant: "outlined" }],
  ["perdido", { label: "Perdido", color: "error", variant: "outlined" }],
  ["liquidado", { label: "Liquidado", color: "error", variant: "filled" }],
]);

const periodText = (selection: YearSelection): string =>
  (selection.kind === "all" ? "total" : yearsLabel(selection.years));

const isZero = (value: number): boolean => Math.abs(value) < MONEY_EPSILON;

export function tradingVerdict(selection: YearSelection, resultado: number): TradingVerdict {
  const periodo = periodText(selection);
  const prefijo = selection.kind === "all" ? "En total" : `En ${periodo}`;
  if (isZero(resultado)) return { texto: `${prefijo} quedaste igual`, monto: null, tono: "neutral" };
  const monto = `${formatUsdt(Math.abs(resultado))} USDT`;
  if (resultado < 0) return { texto: `${prefijo} el trading te sacó`, monto, tono: "error" };
  return { texto: `${prefijo} el trading te dio`, monto, tono: "success" };
}

export function tradingSubtitle({ inicio, pusiste, sacaste, queda }: TradingDTO): string {
  const partes = [
    ...(isZero(inicio) ? [] : [`Empezaste con ${formatUsdt(inicio)}`]),
    `Pusiste ${formatUsdt(pusiste)}`,
    `Sacaste ${formatUsdt(sacaste)}`,
    `Queda ${formatUsdt(queda)} en el exchange`,
  ];
  return partes.join(" · ");
}

export const winRateSub = (ganados: number, total: number): string =>
  (total === 0 ? "—" : formatPercent((ganados / total) * 100));

const tradesLabel = (count: number, singular: string, plural: string): string =>
  (count === 1 ? `1 trade ${singular}` : `${count} trades ${plural}`);

interface BridgeStepInput {
  paso: string;
  valor: number;
  tipo: TradingBarKind | null;
}

const bridgeInputs = ({ componentes, trades }: TradingDTO): BridgeStepInput[] => [
  { paso: COPY_BAR_LABEL, valor: componentes.copy, tipo: "copy" },
  { paso: tradesLabel(trades.ganados, "ganado", "ganados"), valor: componentes.ganados, tipo: null },
  { paso: tradesLabel(trades.perdidos, "perdido", "perdidos"), valor: componentes.perdidos, tipo: null },
  { paso: tradesLabel(trades.liquidados, "liquidado", "liquidados"), valor: componentes.liquidaciones, tipo: null },
  { paso: "Comisiones", valor: componentes.comisiones, tipo: null },
  { paso: "Funding", valor: componentes.funding, tipo: null },
  { paso: "Regalos del exchange", valor: componentes.regalos, tipo: null },
];

const barBetween = (paso: string, desde: number, hasta: number, tipo: TradingBarKind, valor: number): TradingBar => {
  const lo = Math.min(desde, hasta);
  const hi = Math.max(desde, hasta);
  if (lo >= 0) return { paso, valor, base: lo, positivo: hi - lo, negativo: 0, tipo };
  if (hi <= 0) return { paso, valor, base: hi, positivo: 0, negativo: lo - hi, tipo };
  return { paso, valor, base: 0, positivo: hi, negativo: lo, tipo };
};

export function tradingBars(dto: TradingDTO): TradingBar[] {
  const visibles = bridgeInputs(dto).filter(({ valor }) => !isZero(valor));
  const { bars } = visibles.reduce<{ bars: TradingBar[]; acumulado: number }>(
    (state, { paso, valor, tipo }) => {
      const hasta = state.acumulado + valor;
      const kind = tipo ?? (valor > 0 ? "suma" : "resta");
      return { bars: [...state.bars, barBetween(paso, state.acumulado, hasta, kind, valor)], acumulado: hasta };
    },
    { bars: [], acumulado: 0 },
  );
  return [...bars, barBetween("Resultado", 0, dto.resultado, "total", dto.resultado)];
}

export const tradeTitle = ({ moneda, lado }: TradeDTO): string => (lado === null ? moneda : `${moneda} ${lado}`);

const oneDecimal = (value: number): string =>
  new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);

export function tradingInsight({ trades, componentes }: TradingDTO): string | null {
  const { peor, ganados, total } = trades;
  if (peor === null || ganados === 0) return null;
  const sumado = componentes.ganados;
  const perdido = Math.abs(peor.resultado);
  if (sumado <= 0 || perdido <= sumado) return null;
  const detalle = `${peor.moneda}, ${formatDayMonth(peor.fecha)}, ${formatSignedUsdt(peor.resultado)}`;
  const sumaron = ganados === 1 ? "lo que sumó el único ganado" : `lo que sumaron los ${ganados} ganados`;
  return `Ganaste ${ganados} de ${total} trades, pero el peor (${detalle}) borró ${oneDecimal(perdido / sumado)} veces ${sumaron}.`;
}

export const visibleTrades = (lista: TradeDTO[], expanded: boolean): TradeDTO[] =>
  (expanded ? lista : lista.slice(0, TRADING_RECENT_COUNT));

export const showAllTradesLabel = (total: number): string => `Ver los ${total} trades`;

export const tradingNoRowsText = (selection: YearSelection): string =>
  `Sin movimientos de trading en ${periodText(selection)}.`;

export const unknownRowsNote = (count: number): string =>
  `Hay ${count} movimientos que no reconozco; su monto quedó dentro del copy trading.`;

export const tradingFootnote = ({ avisos }: TradingDTO): string =>
  (avisos.desconocidos > 0 ? `${TRADING_FOOTNOTE} ${unknownRowsNote(avisos.desconocidos)}` : TRADING_FOOTNOTE);

export type TradingKpiKey = "trades" | "ganados" | "ganancia" | "perdida";

export interface TradingKpi {
  key: TradingKpiKey;
  label: string;
  value: number;
  format: (value: number) => string;
  sub: string | undefined;
  color: "primary" | "success" | "error";
}

const DASH = "—";
const showDash = (): string => DASH;
const wholeNumber = (value: number): string => String(Math.round(value));

const averageKpi = (key: TradingKpiKey, label: string, average: number | null, color: TradingKpi["color"]): TradingKpi => ({
  key,
  label,
  value: average ?? 0,
  format: average === null ? showDash : formatSignedUsdt,
  sub: average === null ? undefined : "USDT por trade",
  color,
});

export const tradingKpis = ({ trades }: TradingDTO): TradingKpi[] => [
  { key: "trades", label: "Trades", value: trades.total, format: wholeNumber, sub: undefined, color: "primary" },
  {
    key: "ganados",
    label: "Ganados",
    value: trades.ganados,
    format: (value) => `${wholeNumber(value)} de ${trades.total}`,
    sub: winRateSub(trades.ganados, trades.total),
    color: "success",
  },
  averageKpi("ganancia", "Ganancia promedio", trades.gananciaPromedio, "success"),
  averageKpi("perdida", "Pérdida promedio", trades.perdidaPromedio, "error"),
];

export const BY_COIN_COLUMNS = ["Moneda", "Trades", "Ganados", "Resultado trades", "Comisiones + funding", "Total"];
export const TRADES_COLUMNS = ["Fecha", "Operación", "Estado", "Resultado"];
export const BRIDGE_CHART_TITLE = "De dónde salió el resultado";
export const BY_COIN_TITLE = "Por moneda";
export const TRADES_TITLE = "Trades";

export const amountTone = (value: number): "success.main" | "error.main" | "text.primary" => {
  if (isZero(value)) return "text.primary";
  return value > 0 ? "success.main" : "error.main";
};

export interface TradingBarsRange {
  min: number;
  max: number;
}

export const tradingBarsRange = (bars: TradingBar[]): TradingBarsRange =>
  bars.reduce<TradingBarsRange>(
    ({ min, max }, { base, positivo, negativo }) => ({
      min: Math.min(min, base, base + negativo),
      max: Math.max(max, base, base + positivo),
    }),
    { min: 0, max: 0 },
  );

export function splitTickLabel(label: string): string[] {
  const spaces = [...label].flatMap((char, index) => (char === " " ? [index] : []));
  if (spaces.length === 0) return [label];
  const middle = label.length / 2;
  const cut = spaces.reduce((best, index) => (Math.abs(index - middle) < Math.abs(best - middle) ? index : best));
  return [label.slice(0, cut), label.slice(cut + 1)];
}

const SHORT_STEP_LABELS: [RegExp, string][] = [
  [/^Copy/, "Copy"],
  [/ganado/, "Ganados"],
  [/perdido/, "Perdidos"],
  [/liquidado/, "Liquidados"],
  [/^Comisiones/, "Comisiones"],
  [/^Funding/, "Funding"],
  [/^Regalos/, "Regalos"],
  [/^Resultado/, "Resultado"],
];

export const tradingShortStepLabel = (paso: string): string =>
  SHORT_STEP_LABELS.find(([pattern]) => pattern.test(paso))?.[1] ?? paso;

export interface TradingBarLabel {
  texto: string;
  valor: number;
  lado: "arriba" | "abajo";
}

export const barGoesDown = ({ tipo, valor }: Pick<TradingBar, "tipo" | "valor">): boolean =>
  tipo === "resta" || (tipo !== "suma" && valor < 0);

export function tradingBarLabel(bar: TradingBar, compact = false): TradingBarLabel {
  const { base, positivo, negativo, valor } = bar;
  const edges = [base, base + positivo, base + negativo];
  const goesDown = barGoesDown(bar);
  const texto = compact ? formatSignedUsdtCompact(valor) : formatSignedUsdt(valor);
  if (goesDown) return { texto, valor: Math.min(...edges), lado: "abajo" };
  return { texto, valor: Math.max(...edges), lado: "arriba" };
}

const DOMAIN_HEADROOM = 0.12;

export const tradingBarsDomain = (bars: TradingBar[]): TradingBarsRange => {
  const { min, max } = tradingBarsRange(bars);
  const headroom = (max - min) * DOMAIN_HEADROOM;
  return { min: min - headroom, max: max + headroom };
};
