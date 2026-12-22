import type { InstrumentAsset } from "@ledgerly/shared";
import { mepOnDates, type MepResolver } from "../fx/mepOnDate.js";
import { buildInvestments, firstInvestmentDate, investmentRateDates } from "../stats/investments.js";
import { instrumentValuations, needsMep, valuationDates, type DailyClose } from "../stats/instrumentValuations.js";
import { toPercent } from "./priceMoves.js";

export interface InvestmentReturn {
  ars: number | null;
  usd: number | null;
}

const NO_RETURN: InvestmentReturn = { ars: null, usd: null };

const revalued = async (asset: InstrumentAsset, cierres: DailyClose[], hasta: string, resolve: MepResolver): Promise<InstrumentAsset> => {
  const mep = await mepOnDates(resolve, needsMep(asset) ? valuationDates(asset, hasta) : []);
  const { valuaciones } = instrumentValuations({ asset, cierres, mep, hoy: hasta, precioActual: null });
  return { ...asset, valuaciones };
};

const percentOrNull = (ratio: number | null): number | null => (ratio === null ? null : toPercent(ratio));

export const investmentReturn = async (
  assets: InstrumentAsset[], cierres: DailyClose[], hasta: string, resolve: MepResolver,
): Promise<InvestmentReturn> => {
  const valued = await Promise.all(assets.map((asset) => revalued(asset, cierres, hasta, resolve)));
  const desde = firstInvestmentDate(valued);
  const mepHasta = await resolve(hasta);
  if (desde === null || mepHasta === null || valued.some(({ valuaciones }) => valuaciones.length === 0)) return NO_RETURN;
  const fechas = investmentRateDates(valued, desde, hasta);
  const mep = await mepOnDates(resolve, fechas);
  if (mep.size !== fechas.length) return NO_RETURN;
  const { rendimiento } = buildInvestments(valued, desde, hasta, mep, mepHasta).total;
  return { ars: percentOrNull(rendimiento.ars), usd: percentOrNull(rendimiento.usd) };
};
