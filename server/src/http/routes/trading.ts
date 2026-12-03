import { Router } from "express";
import type { Types } from "mongoose";
import { userIdOf } from "../../auth/requireUser.js";
import { HttpError, asyncHandler } from "../errors.js";
import { MacroSeriesModel, TradingEntryModel } from "../../db/models.js";
import { createMepResolver, mepOnDates, NO_MEP } from "../../fx/mepOnDate.js";
import { monthlyTradingFlows, tradingFlowDates } from "../../trading/flows.js";
import { buildTradingSummary, type TradingEntryInput } from "../../trading/summary.js";
import { argentinaDate } from "../../trading/zonedTime.js";
import { earliest, periodParam } from "../period.js";

export const tradingRouter = Router();

const USDT = "USDT";

const loadEntries = async (userId: Types.ObjectId): Promise<TradingEntryInput[]> => {
  const docs = await TradingEntryModel.find({ userId }).lean();
  return docs.map((doc) => ({
    id: doc._id.toString(),
    cuenta: doc.cuenta,
    fecha: doc.fecha,
    orden: doc.orden,
    tipo: doc.tipo,
    detalle: doc.detalle,
    monto: doc.monto,
    saldo: doc.saldo ?? null,
    activo: doc.activo,
    simbolo: doc.simbolo ?? null,
    categoria: doc.categoria,
  }));
};

tradingRouter.get("/", asyncHandler(async (req, res) => {
  const hoy = argentinaDate(new Date());
  const desdeParam = periodParam(req.query.desde);
  const hastaParam = periodParam(req.query.hasta);
  const entries = await loadEntries(userIdOf(req));
  const usdt = entries.filter(({ activo }) => activo === USDT);
  if (usdt.length === 0) {
    res.status(204).end();
    return;
  }
  const hasta = earliest(hastaParam ?? hoy, hoy);
  const firstDate = argentinaDate(new Date(usdt.reduce((min, { fecha }) => Math.min(min, fecha.getTime()), Infinity)));
  const desde = desdeParam ?? earliest(firstDate, hasta);
  res.json(buildTradingSummary(entries, { desde, hasta }));
}));

tradingRouter.get("/flows", asyncHandler(async (req, res) => {
  const [entries, mepPoints] = await Promise.all([
    loadEntries(userIdOf(req)),
    MacroSeriesModel.find({ serie: "usd_mep" }).sort({ fecha: 1 }).lean(),
  ]);
  const fechas = tradingFlowDates(entries);
  const resolve = createMepResolver(mepPoints.map(({ fecha, valor }) => ({ fecha, valor })));
  const mep = await mepOnDates(resolve, fechas);
  if (mep.size !== fechas.length) throw new HttpError(503, NO_MEP);
  res.json({ porMes: monthlyTradingFlows(entries, mep) });
}));
