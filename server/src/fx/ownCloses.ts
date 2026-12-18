import type { InstrumentSource } from "@ledgerly/shared";
import { InstrumentCloseModel } from "../db/models.js";
import { closeOn, mergeCloses, type DailyClose } from "../stats/instrumentValuations.js";
import { fetchInstrumentHistory, isBymaSource, type BymaSource } from "./instrumentPrices.js";
import { liveCloseDate } from "./liveCloseDate.js";

export interface ClosesRequest {
  fuente: InstrumentSource;
  ticker: string;
  desde: string;
  at: Date;
  persist: boolean;
  livePrice: () => Promise<number | null>;
}

export const readOwnCloses = async (fuente: BymaSource, ticker: string): Promise<DailyClose[]> => {
  const rows = await InstrumentCloseModel.find({ fuente, ticker }).sort({ fecha: 1 }).lean();
  return rows.map(({ fecha, cierre }) => ({ fecha, cierre }));
};

export const saveOwnClose = async (fuente: BymaSource, ticker: string, { fecha, cierre }: DailyClose): Promise<void> => {
  await InstrumentCloseModel.updateOne({ fuente, ticker, fecha }, { $set: { cierre } }, { upsert: true });
};

const isValidPrice = (price: number | null): price is number => price !== null && Number.isFinite(price) && price > 0;

const liveCapture = async (livePrice: () => Promise<number | null>, at: Date): Promise<DailyClose | null> => {
  const price = await livePrice();
  return isValidPrice(price) ? { fecha: liveCloseDate(at), cierre: price } : null;
};

const withCapture = (own: DailyClose[], capture: DailyClose | null): DailyClose[] =>
  capture === null ? own : [...own.filter(({ fecha }) => fecha !== capture.fecha), capture];

export const closesFor = async ({ fuente, ticker, desde, at, persist, livePrice }: ClosesRequest): Promise<DailyClose[]> => {
  const remote = await fetchInstrumentHistory(fuente, ticker, desde);
  if (!isBymaSource(fuente)) return remote;
  if (remote.length > 0) return mergeCloses(remote, await readOwnCloses(fuente, ticker));
  const capture = await liveCapture(livePrice, at);
  const own = mergeCloses([], withCapture(await readOwnCloses(fuente, ticker), capture));
  if (closeOn(own, desde) === null) return [];
  if (capture !== null && persist) await saveOwnClose(fuente, ticker, capture);
  return own;
};
