import type { TradingDTO } from "@ledgerly/shared";

export const TRADING: TradingDTO = {
  desde: "2026-01-01",
  hasta: "2026-12-31",
  anios: ["2026"],
  movimientos: 19,
  inicio: 0,
  pusiste: 1500,
  sacaste: 1435,
  queda: 0,
  resultado: -65,
  componentes: { copy: 200, ganados: 50, perdidos: -20, liquidaciones: -300, comisiones: -4, funding: -1, regalos: 10 },
  trades: {
    total: 3,
    ganados: 1,
    perdidos: 1,
    liquidados: 1,
    gananciaPromedio: 50,
    perdidaPromedio: -160,
    peor: { id: "trade-sol-0609", fecha: "2026-06-09", moneda: "SOL", lado: "long", estado: "liquidado", resultado: -300 },
    lista: [
      { id: "trade-eth-0610", fecha: "2026-06-10", moneda: "ETH", lado: "long", estado: "perdido", resultado: -20 },
      { id: "trade-sol-0609", fecha: "2026-06-09", moneda: "SOL", lado: "long", estado: "liquidado", resultado: -300 },
      { id: "trade-btc-0602", fecha: "2026-06-02", moneda: "BTC", lado: "long", estado: "ganado", resultado: 50 },
    ],
  },
  porMoneda: [
    { moneda: "SOL", trades: 1, ganados: 0, resultadoTrades: -300, costos: 0, total: -300 },
    { moneda: "ETH", trades: 1, ganados: 0, resultadoTrades: -20, costos: 0, total: -20 },
    { moneda: "BTC", trades: 1, ganados: 1, resultadoTrades: 50, costos: -5, total: 45 },
  ],
  avisos: { desconocidos: 0 },
};
