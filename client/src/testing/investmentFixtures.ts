import type { InvestmentAlert, InvestmentBridge, InvestmentClassBridge, ManualAssetDTO } from "@ledgerly/shared";

export const BONOS: ManualAssetDTO = {
  id: "a-bonos", nombre: "Bonos", tipo: "inversion", moneda: "ARS", clase: "bonos",
  valuaciones: [{ fecha: "2026-01-01", monto: 1_000_000 }, { fecha: "2026-11-30", monto: 1_800_000 }],
  movimientos: [{ id: "m1", fecha: "2026-06-10", tipo: "aporte", monto: 500_000, cantidad: null }],
  instrumento: null,
};

export const BINANCE: ManualAssetDTO = {
  id: "a-bin", nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto",
  valuaciones: [{ fecha: "2026-01-01", monto: 2000 }, { fecha: "2026-11-30", monto: 3000 }],
  movimientos: [],
  instrumento: null,
};

export const money = (ars: number, usd = ars / 1000) => ({ ars, usd });

export const bridge = (fields: Partial<InvestmentBridge> = {}): InvestmentBridge => ({
  inicio: money(1_000_000), inicioFecha: "2026-01-01", aportes: money(500_000), retiros: money(0),
  aporteNeto: money(500_000), hoy: money(1_800_000), hoyFecha: "2026-11-30", ganancia: money(300_000),
  rendimiento: { ars: 0.2, usd: -0.15 }, sinValuar: money(0), aportesPorMes: [{ mes: "2026-06", ars: 500_000 }],
  avisos: [], ...fields,
});

export const classBridge = (
  clase: InvestmentClassBridge["clase"],
  activoIds: string[],
  fields: Partial<InvestmentBridge> = {},
  alertas: InvestmentAlert[] = [],
): InvestmentClassBridge => ({ ...bridge(fields), clase, activoIds, alertas });

export const shown = (text: string): string => text.replace(/\s/g, " ");
