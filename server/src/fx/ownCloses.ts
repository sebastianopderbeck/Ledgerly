import { InstrumentCloseModel } from "../db/models.js";
import type { DailyClose } from "../stats/instrumentValuations.js";
import type { BymaSource } from "./instrumentPrices.js";

export const readOwnCloses = async (fuente: BymaSource, ticker: string): Promise<DailyClose[]> => {
  const rows = await InstrumentCloseModel.find({ fuente, ticker }).sort({ fecha: 1 }).lean();
  return rows.map(({ fecha, cierre }) => ({ fecha, cierre }));
};

export const saveOwnClose = async (fuente: BymaSource, ticker: string, { fecha, cierre }: DailyClose): Promise<void> => {
  await InstrumentCloseModel.updateOne({ fuente, ticker, fecha }, { $set: { cierre } }, { upsert: true });
};
