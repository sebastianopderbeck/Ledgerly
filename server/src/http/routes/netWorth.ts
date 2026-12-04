import { Router } from "express";
import { isValidObjectId, type Types } from "mongoose";
import { userIdOf } from "../../auth/requireUser.js";
import {
  INSTRUMENT_SOURCES_BY_CLASS, firstOversold, investmentMovementCreateSchema, investmentMovementUpdateSchema,
  isInstrumentAsset, manualAssetCreateSchema, manualAssetUpdateSchema, type AssetValuationDTO, type Currency,
  type InvestmentClass, type InvestmentMovementDTO, type ManualAssetDTO, type ManualAssetType,
} from "@ledgerly/shared";
import { HttpError, asyncHandler } from "../errors.js";
import { earliest, periodParam } from "../period.js";
import {
  AutoCouponModel, MacroSeriesModel, ManualAssetModel, MortgageCouponModel, StatementModel, TransactionModel,
} from "../../db/models.js";
import { toManualAssetDTO } from "../mappers.js";
import { createRegenerationContext, regenerateInstrumentAsset } from "../../import/refreshInstruments.js";
import { buildNetWorth, firstDataMonth, type NetWorthInputs } from "../../stats/netWorth.js";
import { buildInvestments, firstInvestmentDate, investmentRateDates } from "../../stats/investments.js";
import { createMepResolver, mepOnDates, NO_MEP } from "../../fx/mepOnDate.js";
import { pointOnDate } from "../../stats/rateOnDate.js";
import { fetchOficialRate } from "../../fx/dollarRate.js";
import type { SeriePoint } from "../../fx/macroSources.js";

export const netWorthRouter = Router();

const INVALID_ASSET = "Datos del activo inválidos";
const FUTURE_VALUATION = "La fecha de valuación no puede ser futura";
const ASSET_NOT_FOUND = "Activo no encontrado";
const VALUATION_NOT_FOUND = "Valuación no encontrada";
const ONLY_VALUATION = "No se puede borrar la única valuación: borrá el activo";
const NO_USD = "No hay cotización del dólar oficial. Actualizá los datos con el botón de la barra superior.";
const INVALID_MOVEMENT = "Datos del movimiento inválidos";
const NOT_INVESTMENT = "Solo las inversiones llevan aportes y retiros";
const MOVEMENT_NOT_FOUND = "Movimiento no encontrado";
const FUTURE_MOVEMENT = "La fecha del movimiento no puede ser futura";
const CLASS_REQUIRED = "Elegí la clase de la inversión";
const CLASS_ONLY_INVESTMENT = "Solo las inversiones llevan clase";
const HAS_MOVEMENTS = "Tiene aportes o retiros anotados: borralos antes de cambiar el tipo";
const VALUE_IS_AUTOMATIC = "El valor de esta inversión se calcula solo";
const QUANTITY_REQUIRED = "Falta la cantidad";
const OVERSOLD = "Vendés más de lo que tenías a esa fecha";
const BEFORE_START = "La fecha es anterior al alta de la inversión";
const INSTRUMENT_TYPE_LOCKED = "Tiene un instrumento: no se puede cambiar el tipo";
const CLASS_MISMATCH = "La clase no corresponde al instrumento";
const INVESTMENT: ManualAssetType = "inversion";

const todayIso = (): string => new Date().toISOString().slice(0, 10);

const isoOf = (date: Date): string => date.toISOString().slice(0, 10);

const loadInputs = async (hoy: string, userId: Types.ObjectId): Promise<NetWorthInputs> => {
  const [autoCoupons, mortgageCoupons, statements, installments, assets, macro] = await Promise.all([
    AutoCouponModel.find({ userId }).sort({ cuotaNro: 1 }).lean(),
    MortgageCouponModel.find({ userId }).sort({ cuotaNro: 1 }).lean(),
    StatementModel.find({ userId, closingDate: { $ne: null } }).lean(),
    TransactionModel.find({ userId, type: "purchase", isInstallment: true }).lean(),
    ManualAssetModel.find({ userId }).sort({ nombre: 1 }),
    MacroSeriesModel.find({ serie: { $in: ["usd_oficial", "uva"] } }).sort({ fecha: 1 }).lean(),
  ]);
  const serie = (name: string): SeriePoint[] =>
    macro.filter((point) => point.serie === name).map((point) => ({ fecha: point.fecha, valor: point.valor }));
  return {
    hoy,
    autoCoupons: autoCoupons.map((coupon) => ({
      grupo: coupon.grupo, orden: coupon.orden, plan: coupon.plan, modelo: coupon.modelo, cuotaNro: coupon.cuotaNro,
      fechaEmision: isoOf(coupon.fechaEmision), fechaVencimiento: isoOf(coupon.fechaVencimiento),
      valorMovil: coupon.valorMovil, totalAPagar: coupon.totalAPagar,
      totalUsd: coupon.tipoCambioUsd ? coupon.totalAPagar / coupon.tipoCambioUsd : null,
    })),
    mortgageCoupons: mortgageCoupons.map((coupon) => ({
      prestamoNro: coupon.prestamoNro, cuotaNro: coupon.cuotaNro, fechaDebito: isoOf(coupon.fechaDebito),
      capital: coupon.capital, intereses: coupon.intereses, seguroIncendio: coupon.seguroIncendio,
      totalDebitado: coupon.totalDebitado, cuotaPuraUva: coupon.cuotaPuraUva, cotizacionUva: coupon.cotizacionUva,
      tna: coupon.tna,
    })),
    statements: statements.flatMap((statement) => (statement.closingDate
      ? [{
        id: statement._id.toString(),
        issuer: statement.issuer,
        cardLabel: statement.cardLabel,
        closingDate: isoOf(statement.closingDate),
        uploadedAt: (statement as unknown as { uploadedAt: Date }).uploadedAt,
      }]
      : [])),
    installments: installments.map((tx) => ({
      statementId: tx.statementId.toString(), amount: tx.amount, currency: tx.currency as Currency,
      isInstallment: tx.isInstallment, installmentCurrent: tx.installmentCurrent ?? null,
      installmentTotal: tx.installmentTotal ?? null,
    })),
    assets: assets.map(toManualAssetDTO),
    usdSerie: serie("usd_oficial"),
    uvaSerie: serie("uva"),
  };
};

const usdOficialHoy = async (usdSerie: SeriePoint[], hoy: string): Promise<SeriePoint> => {
  const ultimo = pointOnDate(hoy, usdSerie);
  if (ultimo) return ultimo;
  const valor = await fetchOficialRate(hoy);
  if (valor === null) throw new HttpError(503, NO_USD);
  return { fecha: hoy, valor };
};

const assertNotFuture = (valuacion: AssetValuationDTO | undefined): void => {
  if (valuacion && valuacion.fecha > todayIso()) throw new HttpError(400, FUTURE_VALUATION);
};

const findAsset = async (id: string, userId: Types.ObjectId) => {
  const doc = isValidObjectId(id) ? await ManualAssetModel.findOne({ _id: id, userId }) : null;
  if (!doc) throw new HttpError(404, ASSET_NOT_FOUND);
  return doc;
};

type AssetDoc = Awaited<ReturnType<typeof findAsset>>;

const markPendingAfterFailure = async (doc: AssetDoc): Promise<void> => {
  try {
    await ManualAssetModel.updateOne({ _id: doc._id, userId: doc.userId }, { $set: { "instrumento.pendiente": true } });
    if (doc.instrumento) doc.instrumento.pendiente = true;
  } catch (error) {
    console.error(`No se pudo marcar pendiente el activo ${doc.id}`, error);
  }
};

const regenerate = async (doc: AssetDoc): Promise<void> => {
  if (!doc.instrumento) return;
  try {
    const context = await createRegenerationContext({ hoy: todayIso(), live: false });
    await regenerateInstrumentAsset(doc, context, { markPending: true });
  } catch (error) {
    console.error(`No se pudo regenerar el activo ${doc.id}`, error);
    await markPendingAfterFailure(doc);
  }
};

const assertNotOversold = (asset: ManualAssetDTO, changes: Partial<Pick<ManualAssetDTO, "movimientos">> & { cantidadInicial?: number }): void => {
  const { instrumento } = asset;
  if (!instrumento) return;
  const candidate: ManualAssetDTO = {
    ...asset,
    movimientos: changes.movimientos ?? asset.movimientos,
    instrumento: { ...instrumento, cantidadInicial: changes.cantidadInicial ?? instrumento.cantidadInicial },
  };
  if (isInstrumentAsset(candidate) && firstOversold(candidate) !== null) throw new HttpError(400, OVERSOLD);
};

interface MovementInput {
  fecha: string;
  tipo: InvestmentMovementDTO["tipo"];
  monto: number;
  cantidad?: number;
  valor?: number;
}

const assertMovementAllowed = (asset: ManualAssetDTO, { fecha, cantidad, valor }: MovementInput): void => {
  const { instrumento } = asset;
  if (!instrumento) {
    if (cantidad !== undefined) throw new HttpError(400, INVALID_MOVEMENT);
    return;
  }
  if (cantidad === undefined) throw new HttpError(400, QUANTITY_REQUIRED);
  if (valor !== undefined) throw new HttpError(400, INVALID_MOVEMENT);
  if (fecha < instrumento.desde) throw new HttpError(400, BEFORE_START);
};

const upsertValuation = (valuaciones: AssetValuationDTO[], valuacion: AssetValuationDTO): AssetValuationDTO[] =>
  [...valuaciones.filter((current) => current.fecha !== valuacion.fecha), valuacion]
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

const classAfterPatch = (
  tipoActual: ManualAssetType,
  claseActual: InvestmentClass | null,
  movimientos: number,
  tipo: ManualAssetType,
  clase: InvestmentClass | undefined,
): InvestmentClass | null => {
  if (tipo !== INVESTMENT) {
    if (clase !== undefined) throw new HttpError(400, CLASS_ONLY_INVESTMENT);
    if (tipoActual === INVESTMENT && movimientos > 0) throw new HttpError(409, HAS_MOVEMENTS);
    return null;
  }
  const next = clase ?? claseActual;
  if (next === null && tipoActual !== INVESTMENT) throw new HttpError(400, CLASS_REQUIRED);
  return next;
};

netWorthRouter.get("/", asyncHandler(async (req, res) => {
  const hoy = todayIso();
  const inputs = await loadInputs(hoy, userIdOf(req));
  if (firstDataMonth(inputs) === null) {
    res.status(204).end();
    return;
  }
  res.json(buildNetWorth(inputs, await usdOficialHoy(inputs.usdSerie, hoy)));
}));

netWorthRouter.post("/assets", asyncHandler(async (req, res) => {
  const parsed = manualAssetCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, INVALID_ASSET);
  const { nombre, tipo, moneda, clase, aporteInicial, valuacion, instrumento } = parsed.data;
  assertNotFuture(valuacion);
  const movimientos = aporteInicial
    ? [{ fecha: valuacion.fecha, tipo: "aporte", monto: valuacion.monto, cantidad: instrumento?.cantidad }]
    : [];
  const doc = await ManualAssetModel.create({
    userId: userIdOf(req), nombre, tipo, moneda, clase: clase ?? null, valuaciones: [valuacion], movimientos,
    instrumento: instrumento
      ? {
        ticker: instrumento.ticker,
        fuente: instrumento.fuente,
        cantidadInicial: aporteInicial ? 0 : instrumento.cantidad,
        desde: valuacion.fecha,
        ultimoPrecio: null,
        pendiente: false,
      }
      : null,
  });
  await regenerate(doc);
  res.status(201).json(toManualAssetDTO(doc));
}));

netWorthRouter.patch("/assets/:id", asyncHandler(async (req, res) => {
  const parsed = manualAssetUpdateSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw new HttpError(400, INVALID_ASSET);
  const { nombre, tipo, clase, valuacion, cantidadInicial } = parsed.data;
  assertNotFuture(valuacion);
  const doc = await findAsset(req.params.id, userIdOf(req));
  const actual = toManualAssetDTO(doc);
  if (!actual.instrumento && cantidadInicial !== undefined) throw new HttpError(400, INVALID_ASSET);
  if (actual.instrumento) {
    if (valuacion) throw new HttpError(409, VALUE_IS_AUTOMATIC);
    if (tipo !== undefined && tipo !== actual.tipo) throw new HttpError(409, INSTRUMENT_TYPE_LOCKED);
    const claseNueva = clase ?? actual.clase;
    if (!claseNueva || !INSTRUMENT_SOURCES_BY_CLASS[claseNueva].includes(actual.instrumento.fuente)) {
      throw new HttpError(400, CLASS_MISMATCH);
    }
    if (cantidadInicial !== undefined) assertNotOversold(actual, { cantidadInicial });
  }
  const nextClase = classAfterPatch(actual.tipo, actual.clase, actual.movimientos.length, tipo ?? actual.tipo, clase);
  if (nombre !== undefined) doc.nombre = nombre;
  if (tipo !== undefined) doc.tipo = tipo;
  doc.set("clase", nextClase);
  if (valuacion) doc.set("valuaciones", upsertValuation(actual.valuaciones, valuacion));
  if (cantidadInicial !== undefined && doc.instrumento) doc.instrumento.cantidadInicial = cantidadInicial;
  await doc.save();
  if (cantidadInicial !== undefined) await regenerate(doc);
  res.json(toManualAssetDTO(doc));
}));

netWorthRouter.delete("/assets/:id", asyncHandler(async (req, res) => {
  if (isValidObjectId(req.params.id)) await ManualAssetModel.deleteOne({ _id: req.params.id, userId: userIdOf(req) });
  res.status(204).end();
}));

netWorthRouter.delete("/assets/:id/valuations/:fecha", asyncHandler(async (req, res) => {
  const doc = await findAsset(req.params.id, userIdOf(req));
  const { fecha } = req.params;
  const { valuaciones, instrumento } = toManualAssetDTO(doc);
  if (instrumento) throw new HttpError(409, VALUE_IS_AUTOMATIC);
  if (!valuaciones.some((valuacion) => valuacion.fecha === fecha)) throw new HttpError(404, VALUATION_NOT_FOUND);
  if (valuaciones.length === 1) throw new HttpError(409, ONLY_VALUATION);
  doc.set("valuaciones", valuaciones.filter((valuacion) => valuacion.fecha !== fecha));
  await doc.save();
  res.json(toManualAssetDTO(doc));
}));

netWorthRouter.post("/assets/:id/movements", asyncHandler(async (req, res) => {
  const parsed = investmentMovementCreateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, INVALID_MOVEMENT);
  const { fecha, tipo, monto, valor, cantidad } = parsed.data;
  if (fecha > todayIso()) throw new HttpError(400, FUTURE_MOVEMENT);
  const doc = await findAsset(req.params.id, userIdOf(req));
  if (doc.tipo !== INVESTMENT) throw new HttpError(400, NOT_INVESTMENT);
  const actual = toManualAssetDTO(doc);
  assertMovementAllowed(actual, parsed.data);
  assertNotOversold(actual, {
    movimientos: [...actual.movimientos, { id: "nuevo", fecha, tipo, monto, cantidad: cantidad ?? null }],
  });
  doc.movimientos.push({ fecha, tipo, monto, cantidad });
  if (valor !== undefined) {
    doc.set("valuaciones", upsertValuation(toManualAssetDTO(doc).valuaciones, { fecha, monto: valor }));
  }
  await doc.save();
  await regenerate(doc);
  res.status(201).json(toManualAssetDTO(doc));
}));

netWorthRouter.patch("/assets/:id/movements/:movementId", asyncHandler(async (req, res) => {
  const parsed = investmentMovementUpdateSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw new HttpError(400, INVALID_MOVEMENT);
  const { fecha, tipo, monto, cantidad } = parsed.data;
  if (fecha > todayIso()) throw new HttpError(400, FUTURE_MOVEMENT);
  const doc = await findAsset(req.params.id, userIdOf(req));
  const movimiento = doc.movimientos.find(({ _id }) => _id.toString() === req.params.movementId);
  if (!movimiento) throw new HttpError(404, MOVEMENT_NOT_FOUND);
  const actual = toManualAssetDTO(doc);
  assertMovementAllowed(actual, parsed.data);
  assertNotOversold(actual, {
    movimientos: actual.movimientos.map((current) => (current.id === req.params.movementId
      ? { ...current, fecha, tipo, monto, cantidad: cantidad ?? null }
      : current)),
  });
  movimiento.set({ fecha, tipo, monto, cantidad });
  await doc.save();
  await regenerate(doc);
  res.json(toManualAssetDTO(doc));
}));

netWorthRouter.delete("/assets/:id/movements/:movementId", asyncHandler(async (req, res) => {
  const doc = await findAsset(req.params.id, userIdOf(req));
  const { movementId } = req.params;
  const actual = toManualAssetDTO(doc);
  if (!actual.movimientos.some((movimiento) => movimiento.id === movementId)) throw new HttpError(404, MOVEMENT_NOT_FOUND);
  assertNotOversold(actual, { movimientos: actual.movimientos.filter((movimiento) => movimiento.id !== movementId) });
  doc.set("movimientos", doc.movimientos.filter((movimiento) => movimiento._id.toString() !== movementId));
  await doc.save();
  await regenerate(doc);
  res.json(toManualAssetDTO(doc));
}));

netWorthRouter.get("/investments", asyncHandler(async (req, res) => {
  const hoy = todayIso();
  const desdeParam = periodParam(req.query.desde);
  const hastaParam = periodParam(req.query.hasta);
  const [docs, mepPoints] = await Promise.all([
    ManualAssetModel.find({ userId: userIdOf(req), tipo: INVESTMENT }).sort({ nombre: 1 }),
    MacroSeriesModel.find({ serie: "usd_mep" }).sort({ fecha: 1 }).lean(),
  ]);
  const assets = docs.map(toManualAssetDTO);
  if (assets.length === 0) {
    res.status(204).end();
    return;
  }
  const hasta = earliest(hastaParam ?? hoy, hoy);
  const desde = desdeParam ?? earliest(firstInvestmentDate(assets) ?? hasta, hasta);
  const resolve = createMepResolver(mepPoints.map(({ fecha, valor }) => ({ fecha, valor })));
  const fechas = investmentRateDates(assets, desde, hasta);
  const mep = await mepOnDates(resolve, fechas);
  const mepHasta = await resolve(hasta);
  if (mep.size !== fechas.length || !mepHasta) throw new HttpError(503, NO_MEP);
  res.json(buildInvestments(assets, desde, hasta, mep, mepHasta));
}));
