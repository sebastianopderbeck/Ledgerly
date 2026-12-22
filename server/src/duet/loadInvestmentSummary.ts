import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import {
  holdingOn, INSTRUMENT_NATIVE_CURRENCY, investmentSummaryAssetSchema, investmentSummarySchema, isInstrumentAsset, NO_CLASS,
  type InstrumentAsset, type InstrumentSource, type InvestmentSummary, type InvestmentSummaryAsset, type ManualAssetDTO,
} from "@ledgerly/shared";
import { MacroSeriesModel, ManualAssetModel } from "../db/models.js";
import { toManualAssetDTO } from "../http/mappers.js";
import { fetchBymaQuotes, isBymaSource, PriceSourceError, type BymaQuotes, type BymaSource } from "../fx/instrumentPrices.js";
import { createMepResolver, type MepResolver } from "../fx/mepOnDate.js";
import { closesFor } from "../fx/ownCloses.js";
import { addMonthsClamped } from "../stats/months.js";
import type { DailyClose } from "../stats/instrumentValuations.js";
import { argentinaDate } from "../trading/zonedTime.js";
import { argentinaIso } from "./argentinaClock.js";
import { investmentReturn } from "./investmentReturn.js";
import { fetchMarketHolidays, ruedaOn, type Holidays } from "./marketCalendar.js";
import { priceMoves } from "./priceMoves.js";

const HELD_TOLERANCE = 1e-9;

interface Holding {
  ticker: string;
  fuente: InstrumentSource;
  assets: InstrumentAsset[];
}

interface MarketData {
  at: Date;
  hoy: string;
  holidays: Holidays;
  quotes: Map<BymaSource, BymaQuotes | null>;
  mep: MepResolver;
}

export const summaryFileName = (dia: string): string => `inversiones-${dia}.json`;

export const controlOf = (activos: InvestmentSummaryAsset[]): string =>
  createHash("sha256").update(JSON.stringify(activos)).digest("hex").slice(0, 12);

const holdingKey = ({ instrumento }: InstrumentAsset): string => `${instrumento.fuente}:${instrumento.ticker}`;

export const heldInstruments = (assets: ManualAssetDTO[], hoy: string): Holding[] => {
  const instruments = assets.filter(isInstrumentAsset);
  return [...new Set(instruments.map(holdingKey))]
    .map((key) => instruments.filter((asset) => holdingKey(asset) === key))
    .map((group) => ({ ticker: group[0].instrumento.ticker, fuente: group[0].instrumento.fuente, assets: group }))
    .filter((holding) => holding.assets.reduce((total, asset) => total + holdingOn(asset, hoy), 0) > HELD_TOLERANCE)
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
};

export const classesWithoutTicker = (assets: ManualAssetDTO[]): InvestmentSummary["sinTicker"] => {
  const held = assets.filter((asset) => !isInstrumentAsset(asset) && (asset.valuaciones.at(-1)?.monto ?? 0) > 0);
  return [...new Set(held.map(({ clase }) => clase ?? NO_CLASS))].sort();
};

const earliest = (fechas: string[]): string => fechas.reduce((first, fecha) => (fecha < first ? fecha : first));

const loadCloses = async ({ fuente, ticker, assets }: Holding, { at, hoy }: MarketData): Promise<DailyClose[]> => {
  const desde = earliest(assets.map(({ instrumento }) => instrumento.desde));
  try {
    return await closesFor({
      fuente,
      ticker,
      desde: fuente === "cripto" ? earliest([desde, addMonthsClamped(hoy, -1)]) : desde,
      at,
      persist: false,
      livePrice: async () => null,
    });
  } catch (error) {
    if (error instanceof PriceSourceError) return [];
    throw error;
  }
};

const describeHolding = async (holding: Holding, market: MarketData): Promise<InvestmentSummaryAsset | null> => {
  const { fuente, ticker, assets } = holding;
  const moves = priceMoves({
    fuente,
    ticker,
    cierres: await loadCloses(holding, market),
    quotes: isBymaSource(fuente) ? market.quotes.get(fuente) ?? null : null,
    holidays: market.holidays,
    at: market.at,
  });
  if (!moves) return null;
  return investmentSummaryAssetSchema.parse({
    ticker,
    clase: assets[0].clase,
    fuente,
    moneda: INSTRUMENT_NATIVE_CURRENCY[fuente],
    precio: moves.precio,
    variacion: moves.variacion,
    desdeLaCompra: await investmentReturn(assets, moves.cierres, market.hoy, market.mep),
  });
};

const loadQuotes = async (holdings: Holding[], at: Date): Promise<MarketData["quotes"]> => {
  const sources = [...new Set(holdings.map(({ fuente }) => fuente).filter(isBymaSource))];
  return new Map(await Promise.all(sources.map(async (fuente) =>
    [fuente, await fetchBymaQuotes(fuente, at).catch(() => null)] as const)));
};

export async function loadInvestmentSummary(userId: Types.ObjectId, at: Date): Promise<InvestmentSummary> {
  const hoy = argentinaDate(at);
  const [docs, mepPoints, holidays] = await Promise.all([
    ManualAssetModel.find({ userId, tipo: "inversion" }),
    MacroSeriesModel.find({ serie: "usd_mep" }).sort({ fecha: 1 }).lean(),
    fetchMarketHolidays(hoy.slice(0, 4)),
  ]);
  const assets = docs.map(toManualAssetDTO);
  const holdings = heldInstruments(assets, hoy);
  const market: MarketData = {
    at,
    hoy,
    holidays,
    quotes: await loadQuotes(holdings, at),
    mep: createMepResolver(mepPoints.map(({ fecha, valor }) => ({ fecha, valor }))),
  };
  const described = await Promise.all(holdings.map(async (holding) =>
    ({ ticker: holding.ticker, asset: await describeHolding(holding, market) })));
  const activos = described.flatMap(({ asset }) => (asset ? [asset] : []));
  return investmentSummarySchema.parse({
    tipo: "inversiones",
    dia: hoy,
    generado: argentinaIso(at),
    rueda: ruedaOn(hoy, holidays),
    activos,
    sinTicker: classesWithoutTicker(assets),
    sinPrecio: described.flatMap(({ ticker, asset }) => (asset ? [] : [ticker])),
    control: controlOf(activos),
  });
}
