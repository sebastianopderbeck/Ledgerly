import {
  INSTRUMENT_PRICE_UNIT, holdingOn, isInstrumentAsset,
  type Currency, type InstrumentAsset, type InstrumentOptionDTO, type InstrumentPriceDTO, type InstrumentSource, type InvestmentClass,
  type ManualAssetDTO,
} from "@ledgerly/shared";
import { ApiError } from "./api/client.js";
import { formatMoney } from "./format.js";
import { formatDayMonth } from "./isoDate.js";
import { parseMoneyInput } from "./moneyInput.js";

export interface InstrumentPriceQuery {
  fuente: InstrumentSource;
  ticker: string;
  fecha: string;
  moneda: Currency;
}

export const NO_INSTRUMENT_LABEL = "Sin instrumento (valor a mano)";
export const INSTRUMENT_LABEL = "Instrumento";
export const QUANTITY_LABEL = "Cantidad";
export const BOND_PAYMENTS_NOTE = "Los pagos de renta y amortización todavía no se descuentan: el día de pago el valor baja";
export const PENDING_SAVE_NOTICE = "Se guardó; el precio se actualiza cuando la fuente responda";
export const INSTRUMENT_LOCKED_NOTE = "Con instrumento, el tipo y la clase no se pueden cambiar";
export const AUTOMATIC_VALUE_HINT = "El valor de las inversiones con instrumento se calcula solo";

const CRYPTO_DECIMALS = 8;
const CRYPTO_FACTOR = 10 ** CRYPTO_DECIMALS;
const CRYPTO_FLOOR_EPSILON = 1e-6;

const WHOLE_FORMAT = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const CRYPTO_FORMAT = new Intl.NumberFormat("es-AR", { maximumFractionDigits: CRYPTO_DECIMALS });

const UNIT_LABELS: Record<Exclude<InstrumentSource, "cripto">, string> = {
  bonos: "nominales",
  acciones: "acciones",
  cedears: "CEDEARs",
};

export const instrumentOf = ({ instrumento }: InstrumentAsset): InstrumentOptionDTO => ({
  ticker: instrumento.ticker,
  fuente: instrumento.fuente,
});

export type AlertAction = "edit" | "value";

export const alertAction = (assets: ManualAssetDTO[], assetId: string): AlertAction => {
  const asset = assets.find(({ id }) => id === assetId);
  return asset !== undefined && isInstrumentAsset(asset) ? "edit" : "value";
};

export const unitLabel = (fuente: InstrumentSource, ticker: string): string =>
  (fuente === "cripto" ? ticker : UNIT_LABELS[fuente]);

export function proposedQuantity(
  monto: number | null,
  quote: InstrumentPriceDTO | undefined,
  fuente: InstrumentSource,
): number | null {
  if (monto === null || quote === undefined || quote.precio <= 0) return null;
  const raw = monto / (quote.precio / quote.unidad);
  const quantity = fuente === "cripto" ? Math.floor(raw * CRYPTO_FACTOR + CRYPTO_FLOOR_EPSILON) / CRYPTO_FACTOR : Math.floor(raw);
  return quantity > 0 ? quantity : null;
}

export const formatQuantity = (cantidad: number, fuente: InstrumentSource): string =>
  (fuente === "cripto" ? CRYPTO_FORMAT : WHOLE_FORMAT).format(cantidad);

export const quantityInput = (
  editada: boolean,
  texto: string,
  propuesta: number | null,
  fuente: InstrumentSource,
): string => {
  if (editada) return texto;
  return propuesta === null ? "" : formatQuantity(propuesta, fuente);
};

const SINGLE_DOT_DECIMAL = /^\d+\.\d+$/;

export function parseQuantityInput(texto: string, fuente: InstrumentSource): number | null {
  const compact = texto.replace(/\s/g, "");
  if (fuente === "cripto" && !compact.includes(",") && SINGLE_DOT_DECIMAL.test(compact)) return Number(compact);
  return parseMoneyInput(texto);
}

export function quantityValue(
  editada: boolean,
  texto: string,
  propuesta: number | null,
  fuente: InstrumentSource,
): number | null {
  const value = editada ? parseQuantityInput(texto, fuente) : propuesta;
  return value !== null && value > 0 ? value : null;
}

const NOT_FOUND = 404;

export const isMissingPriceError = (error: Error | null): boolean =>
  error instanceof ApiError && error.status === NOT_FOUND;

const priceUnitSuffix = (unidad: number): string => (unidad === 100 ? " c/100" : " c/u");

export const quoteHint = ({ fecha, precio, unidad }: InstrumentPriceDTO, moneda: Currency): string =>
  `≈ ${formatMoney(precio, moneda)}${priceUnitSuffix(unidad)} (cierre del ${formatDayMonth(fecha)})`;

export function holdingLabel(asset: InstrumentAsset, hoy: string): string {
  const { ticker, fuente, ultimoPrecio } = asset.instrumento;
  const base = `${formatQuantity(holdingOn(asset, hoy), fuente)} ${ticker}`;
  if (ultimoPrecio === null) return base;
  const unit = INSTRUMENT_PRICE_UNIT[fuente] === 100 ? " c/100" : "";
  return `${base} · ${formatMoney(ultimoPrecio.precio, asset.moneda)}${unit} al ${formatDayMonth(ultimoPrecio.fecha)}`;
}

export const holdingHint = (asset: InstrumentAsset, fecha: string): string => {
  const { ticker, fuente } = asset.instrumento;
  return `Tenías ${formatQuantity(holdingOn(asset, fecha), fuente)} ${unitLabel(fuente, ticker)}`;
};

export const manualValueAssets = (assets: ManualAssetDTO[]): ManualAssetDTO[] =>
  assets.filter((asset) => !isInstrumentAsset(asset));

export const showsBondPaymentsNote = (clase: InvestmentClass | null, assets: ManualAssetDTO[]): boolean =>
  clase === "bonos" && assets.some(isInstrumentAsset);
