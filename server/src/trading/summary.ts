import type { TradeDTO, TradeState, TradingAccount, TradingCoinDTO, TradingDTO } from "@ledgerly/shared";
import { argentinaDate, argentinaDayStart } from "./zonedTime.js";
import type { TradingCategory } from "./types.js";

export type TradingEntryInput = {
  id: string;
  cuenta: TradingAccount;
  fecha: Date;
  orden: number;
  tipo: string;
  detalle: string;
  monto: number;
  saldo: number | null;
  activo: string;
  simbolo: string | null;
  categoria: TradingCategory;
};

export type TradingPeriod = { desde: string; hasta: string };

const USDT = "USDT";
const LIQUIDATION_TYPE = "Forced liquidation";
const DAY_MS = 86_400_000;

const round2 = (value: number): number => {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const average = (values: number[]): number | null =>
  values.length === 0 ? null : round2(sum(values) / values.length);

const chronological = (a: TradingEntryInput, b: TradingEntryInput): number =>
  a.fecha.getTime() - b.fecha.getTime() || a.orden - b.orden;

export const tradeSide = (detalle: string): "long" | "short" | null => {
  if (/long/i.test(detalle)) return "long";
  if (/short/i.test(detalle)) return "short";
  return null;
};

const nextDay = (fecha: string): string =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

const balanceBefore = (sorted: TradingEntryInput[], instant: Date): number => {
  const accounts = new Map<TradingAccount, number>();
  sorted.forEach((entry) => {
    if (entry.fecha.getTime() < instant.getTime() && entry.saldo !== null) {
      accounts.set(entry.cuenta, entry.saldo);
    }
  });
  return sum([...accounts.values()]);
};

const tradeState = (entry: TradingEntryInput): TradeState => {
  if (entry.tipo === LIQUIDATION_TYPE) return "liquidado";
  return entry.monto > 0 ? "ganado" : "perdido";
};

const coinOf = (simbolo: string | null): string => (simbolo ?? "").split("-")[0];

const toTrade = (entry: TradingEntryInput): TradeDTO => ({
  id: entry.id,
  fecha: argentinaDate(entry.fecha),
  moneda: coinOf(entry.simbolo),
  lado: tradeSide(entry.detalle),
  estado: tradeState(entry),
  resultado: round2(entry.monto),
});

const amountsOf = (rows: TradingEntryInput[], categoria: TradingCategory): number[] =>
  rows.filter((row) => row.categoria === categoria).map((row) => row.monto);

const buildCoins = (period: TradingEntryInput[]): TradingCoinDTO[] => {
  const symbols = new Set(
    period
      .filter((row) => row.simbolo && ["trade", "comision", "funding"].includes(row.categoria))
      .map((row) => coinOf(row.simbolo)),
  );
  return [...symbols]
    .map((moneda) => {
      const rows = period.filter((row) => row.simbolo && coinOf(row.simbolo) === moneda);
      const trades = rows.filter((row) => row.categoria === "trade");
      const costs = rows.filter((row) => row.categoria === "comision" || row.categoria === "funding");
      const resultadoTrades = sum(trades.map((row) => row.monto));
      const costos = sum(costs.map((row) => row.monto));
      return {
        moneda,
        trades: trades.length,
        ganados: trades.filter((row) => tradeState(row) === "ganado").length,
        resultadoTrades: round2(resultadoTrades),
        costos: round2(costos),
        total: round2(resultadoTrades + costos),
      };
    })
    .sort((a, b) => a.total - b.total);
};

export const buildTradingSummary = (entries: TradingEntryInput[], period: TradingPeriod): TradingDTO => {
  const usdt = entries.filter((entry) => entry.activo === USDT).sort(chronological);
  const start = argentinaDayStart(period.desde).getTime();
  const end = argentinaDayStart(nextDay(period.hasta)).getTime();
  const inPeriod = usdt.filter((entry) => entry.fecha.getTime() >= start && entry.fecha.getTime() < end);

  const inicio = balanceBefore(usdt, argentinaDayStart(period.desde));
  const queda = balanceBefore(usdt, argentinaDayStart(nextDay(period.hasta)));
  const pusiste = sum(amountsOf(inPeriod, "deposito"));
  const sacaste = -sum(amountsOf(inPeriod, "retiro"));
  const resultado = sacaste + queda - pusiste - inicio;

  const trades = inPeriod.filter((row) => row.categoria === "trade");
  const liquidated = trades.filter((row) => tradeState(row) === "liquidado");
  const closed = trades.filter((row) => tradeState(row) !== "liquidado");
  const won = trades.filter((row) => tradeState(row) === "ganado");
  const lost = trades.filter((row) => tradeState(row) !== "ganado");

  const ganados = sum(closed.filter((row) => row.monto > 0).map((row) => row.monto));
  const perdidos = sum(closed.filter((row) => row.monto <= 0).map((row) => row.monto));
  const liquidaciones = sum(liquidated.map((row) => row.monto));
  const comisiones = sum(amountsOf(inPeriod, "comision"));
  const funding = sum(amountsOf(inPeriod, "funding"));
  const regalos = sum(amountsOf(inPeriod, "regalo"));
  const copy = resultado - (ganados + perdidos + liquidaciones + comisiones + funding + regalos);

  const newestFirst = [...trades].sort((a, b) => chronological(b, a)).map(toTrade);
  const worst = trades.length === 0 ? null : trades.reduce((min, row) => (row.monto < min.monto ? row : min));
  const years = [...new Set(usdt.map((entry) => argentinaDate(entry.fecha).slice(0, 4)))].sort();

  return {
    desde: period.desde,
    hasta: period.hasta,
    anios: years,
    movimientos: inPeriod.length,
    inicio: round2(inicio),
    pusiste: round2(pusiste),
    sacaste: round2(sacaste),
    queda: round2(queda),
    resultado: round2(resultado),
    componentes: {
      copy: round2(copy),
      ganados: round2(ganados),
      perdidos: round2(perdidos),
      liquidaciones: round2(liquidaciones),
      comisiones: round2(comisiones),
      funding: round2(funding),
      regalos: round2(regalos),
    },
    trades: {
      total: trades.length,
      ganados: won.length,
      perdidos: trades.filter((row) => tradeState(row) === "perdido").length,
      liquidados: liquidated.length,
      gananciaPromedio: average(won.map((row) => row.monto)),
      perdidaPromedio: average(lost.map((row) => row.monto)),
      peor: worst ? toTrade(worst) : null,
      lista: newestFirst,
    },
    porMoneda: buildCoins(inPeriod),
    avisos: { desconocidos: inPeriod.filter((row) => row.categoria === "desconocido").length },
  };
};
