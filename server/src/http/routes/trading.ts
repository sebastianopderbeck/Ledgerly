import { Router } from "express";
import { userIdOf } from "../../auth/requireUser.js";
import { asyncHandler } from "../errors.js";
import { TradingEntryModel } from "../../db/models.js";
import { buildTradingSummary, type TradingEntryInput } from "../../trading/summary.js";
import { argentinaDate } from "../../trading/zonedTime.js";
import { earliest, periodParam } from "../period.js";

export const tradingRouter = Router();

const USDT = "USDT";

tradingRouter.get("/", asyncHandler(async (req, res) => {
  const hoy = argentinaDate(new Date());
  const desdeParam = periodParam(req.query.desde);
  const hastaParam = periodParam(req.query.hasta);
  const docs = await TradingEntryModel.find({ userId: userIdOf(req) }).lean();
  const entries: TradingEntryInput[] = docs.map((doc) => ({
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
