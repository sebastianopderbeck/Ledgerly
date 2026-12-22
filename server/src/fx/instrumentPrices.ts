import {
  INSTRUMENT_SOURCES_BY_CLASS,
  type InstrumentOptionDTO,
  type InstrumentSource,
  type InvestmentClass,
} from "@ledgerly/shared";
import { PRICE_MAX_AGE_DAYS, type DailyClose } from "../stats/instrumentValuations.js";

const DATA912 = "https://data912.com";
const BINANCE = "https://data-api.binance.vision/api/v3";
const BINANCE_PAGE_SIZE = 1000;
const BINANCE_INVALID_SYMBOL = -1121;
const DAY_MS = 86_400_000;
const OPTIONS_TTL_MS = 10 * 60_000;
const USDT = "USDT";

export type BymaSource = Exclude<InstrumentSource, "cripto">;

const BYMA_PATHS: Record<BymaSource, { historical: string; live: string }> = {
  bonos: { historical: "bonds", live: "arg_bonds" },
  acciones: { historical: "stocks", live: "arg_stocks" },
  cedears: { historical: "cedears", live: "arg_cedears" },
};

interface BymaCandle {
  date: string;
  c: number;
}

interface BymaLive {
  symbol: string;
  c: number;
  v?: number;
}

export interface BymaQuotes {
  tomado: Date;
  cotizaciones: Map<string, { precio: number; operado: boolean }>;
}

interface BinanceTicker {
  symbol: string;
  price: string;
}

export class PriceSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PriceSourceError";
  }
}

const request = async (url: string): Promise<Response> => {
  try {
    return await fetch(url);
  } catch (error) {
    throw new PriceSourceError(`No se pudo consultar ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
};

const readJson = async (res: Response, url: string): Promise<unknown> => {
  try {
    return await res.json();
  } catch {
    throw new PriceSourceError(`Respuesta inválida de ${url}`);
  }
};

const getJson = async (url: string): Promise<unknown> => {
  const res = await request(url);
  if (!res.ok) throw new PriceSourceError(`${url} respondió ${res.status}`);
  return readJson(res, url);
};

export const isBymaSource = (fuente: InstrumentSource): fuente is BymaSource => fuente !== "cripto";

const isValidClose = (value: number): boolean => Number.isFinite(value) && value > 0;

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

const fetchBymaHistory = async (fuente: BymaSource, ticker: string): Promise<DailyClose[]> => {
  const body = await getJson(`${DATA912}/historical/${BYMA_PATHS[fuente].historical}/${ticker}`);
  if (!Array.isArray(body)) return [];
  return (body as BymaCandle[])
    .filter(({ c }) => isValidClose(c))
    .map(({ date, c }) => ({ fecha: date, cierre: c }));
};

const fetchBinanceHistory = async (ticker: string, desde: string): Promise<DailyClose[]> => {
  const closes: DailyClose[] = [];
  let startTime = Date.parse(`${desde}T00:00:00Z`) - PRICE_MAX_AGE_DAYS * DAY_MS;
  for (;;) {
    const url = `${BINANCE}/klines?symbol=${ticker}${USDT}&interval=1d&startTime=${startTime}&limit=${BINANCE_PAGE_SIZE}`;
    const res = await request(url);
    if (!res.ok) {
      const body = (await readJson(res, url).catch(() => null)) as { code?: number } | null;
      if (res.status === 400 && body?.code === BINANCE_INVALID_SYMBOL) return [];
      throw new PriceSourceError(`${url} respondió ${res.status}`);
    }
    const body = await readJson(res, url);
    if (!Array.isArray(body)) throw new PriceSourceError(`Respuesta inesperada de ${url}`);
    const klines = body as (string | number)[][];
    for (const kline of klines) {
      const cierre = Number(kline[4]);
      if (isValidClose(cierre)) closes.push({ fecha: utcDay(Number(kline[0])), cierre });
    }
    if (klines.length < BINANCE_PAGE_SIZE) return closes;
    startTime = Number(klines[klines.length - 1][0]) + DAY_MS;
  }
};

export const fetchInstrumentHistory = (fuente: InstrumentSource, ticker: string, desde: string): Promise<DailyClose[]> =>
  isBymaSource(fuente) ? fetchBymaHistory(fuente, ticker) : fetchBinanceHistory(ticker, desde);

const fetchBymaLive = async (fuente: BymaSource): Promise<Map<string, number>> => {
  const body = await getJson(`${DATA912}/live/${BYMA_PATHS[fuente].live}`);
  if (!Array.isArray(body)) throw new PriceSourceError(`Respuesta inesperada de precios en vivo de ${fuente}`);
  return new Map((body as BymaLive[]).filter(({ c }) => isValidClose(c)).map(({ symbol, c }) => [symbol, c]));
};

const cacheAgeMs = (res: Response): number => {
  const seconds = Number(res.headers.get("age") ?? 0);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
};

export const fetchBymaQuotes = async (fuente: BymaSource, at: Date): Promise<BymaQuotes> => {
  const url = `${DATA912}/live/${BYMA_PATHS[fuente].live}`;
  const res = await request(url);
  if (!res.ok) throw new PriceSourceError(`${url} respondió ${res.status}`);
  const body = await readJson(res, url);
  if (!Array.isArray(body)) throw new PriceSourceError(`Respuesta inesperada de precios en vivo de ${fuente}`);
  return {
    tomado: new Date(at.getTime() - cacheAgeMs(res)),
    cotizaciones: new Map((body as BymaLive[])
      .filter(({ c }) => isValidClose(c))
      .map(({ symbol, c, v }) => [symbol, { precio: c, operado: v !== undefined && v > 0 }])),
  };
};

export const fetchCryptoChange24h = async (ticker: string): Promise<number | null> => {
  const url = `${BINANCE}/ticker/24hr?symbol=${ticker}${USDT}`;
  const body = (await getJson(url)) as { priceChangePercent?: string } | null;
  const change = Number.parseFloat(body?.priceChangePercent ?? "");
  return Number.isFinite(change) ? change / 100 : null;
};

const fetchBinanceLive = async (): Promise<Map<string, number>> => {
  const body = await getJson(`${BINANCE}/ticker/price`);
  if (!Array.isArray(body)) throw new PriceSourceError("Respuesta inesperada de precios de Binance");
  return new Map(
    (body as BinanceTicker[])
      .filter(({ symbol, price }) => symbol.endsWith(USDT) && symbol.length > USDT.length && isValidClose(Number(price)))
      .map(({ symbol, price }) => [symbol.slice(0, -USDT.length), Number(price)]),
  );
};

export const fetchLivePrices = (fuente: InstrumentSource): Promise<Map<string, number>> =>
  isBymaSource(fuente) ? fetchBymaLive(fuente) : fetchBinanceLive();

export const baseTickers = (symbols: string[]): string[] => {
  const known = new Set(symbols);
  return symbols
    .filter((symbol) => !(/[DC]$/.test(symbol) && known.has(symbol.slice(0, -1))))
    .sort();
};

const fetchSourceOptions = async (fuente: InstrumentSource): Promise<InstrumentOptionDTO[]> => {
  const tickers = [...(await fetchLivePrices(fuente)).keys()];
  const names = isBymaSource(fuente) ? baseTickers(tickers) : tickers;
  return names.map((ticker) => ({ ticker, fuente }));
};

export const fetchInstrumentOptions = async (clase: InvestmentClass): Promise<InstrumentOptionDTO[]> => {
  const lists = await Promise.all(INSTRUMENT_SOURCES_BY_CLASS[clase].map(fetchSourceOptions));
  return lists.flat().sort((a, b) => a.ticker.localeCompare(b.ticker));
};

export const createInstrumentOptionsCache = (now: () => number = Date.now) => {
  const cache = new Map<InvestmentClass, { expiresAt: number; options: InstrumentOptionDTO[] }>();
  return async (clase: InvestmentClass): Promise<InstrumentOptionDTO[]> => {
    const hit = cache.get(clase);
    if (hit && hit.expiresAt > now()) return hit.options;
    const options = await fetchInstrumentOptions(clase);
    cache.set(clase, { expiresAt: now() + OPTIONS_TTL_MS, options });
    return options;
  };
};
