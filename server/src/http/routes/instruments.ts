import { Router } from "express";
import {
  currencySchema, INSTRUMENT_NATIVE_CURRENCY, INSTRUMENT_PRICE_UNIT, instrumentSourceSchema, investmentClassSchema,
  isoDateSchema, tickerSchema, type InstrumentPriceDTO,
} from "@ledgerly/shared";
import { z } from "zod";
import { HttpError, asyncHandler } from "../errors.js";
import { MacroSeriesModel } from "../../db/models.js";
import { createInstrumentOptionsCache, fetchInstrumentHistory, PriceSourceError } from "../../fx/instrumentPrices.js";
import { createMepResolver, NO_MEP } from "../../fx/mepOnDate.js";
import { closeOn } from "../../stats/instrumentValuations.js";

export const instrumentsRouter: Router = Router();

const INVALID_CLASS = "Clase inválida";
const INVALID_PRICE_QUERY = "Consulta de precio inválida";
const NO_PRICE = "Ese instrumento no tiene precios para esa fecha";
const SOURCE_DOWN = "No se pudo consultar la fuente de precios";

const todayIso = (): string => new Date().toISOString().slice(0, 10);

const optionsFor = createInstrumentOptionsCache();

const priceQuerySchema = z.object({
  fuente: instrumentSourceSchema,
  ticker: tickerSchema,
  fecha: isoDateSchema,
  moneda: currencySchema,
});

const sourceDownAsHttp = (error: unknown): unknown =>
  error instanceof PriceSourceError ? new HttpError(503, SOURCE_DOWN) : error;

instrumentsRouter.get("/", asyncHandler(async (req, res) => {
  const clase = investmentClassSchema.safeParse(req.query.clase);
  if (!clase.success) throw new HttpError(400, INVALID_CLASS);
  res.json(await optionsFor(clase.data).catch((error: unknown) => {
    throw sourceDownAsHttp(error);
  }));
}));

instrumentsRouter.get("/:fuente/:ticker/price", asyncHandler(async (req, res) => {
  const query = priceQuerySchema.safeParse({ ...req.params, fecha: req.query.fecha, moneda: req.query.moneda });
  if (!query.success || query.data.fecha > todayIso()) throw new HttpError(400, INVALID_PRICE_QUERY);
  const { fuente, ticker, fecha, moneda } = query.data;
  const historial = await fetchInstrumentHistory(fuente, ticker, fecha).catch((error: unknown) => {
    throw sourceDownAsHttp(error);
  });
  const cierre = closeOn(historial, fecha);
  if (!cierre) throw new HttpError(404, NO_PRICE);
  const nativa = INSTRUMENT_NATIVE_CURRENCY[fuente];
  const response = (precio: number): InstrumentPriceDTO => ({ fecha: cierre.fecha, precio, unidad: INSTRUMENT_PRICE_UNIT[fuente] });
  if (nativa === moneda) {
    res.json(response(cierre.cierre));
    return;
  }
  const mepPoints = await MacroSeriesModel.find({ serie: "usd_mep" }).sort({ fecha: 1 }).lean();
  const mep = await createMepResolver(mepPoints.map(({ fecha, valor }) => ({ fecha, valor })))(fecha);
  if (!mep) throw new HttpError(503, NO_MEP);
  res.json(response(moneda === "USD" ? cierre.cierre / mep.valor : cierre.cierre * mep.valor));
}));
