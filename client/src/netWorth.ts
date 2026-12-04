import {
  INSTRUMENT_SOURCES_BY_CLASS, isInstrumentAsset,
  type AssetValuationDTO, type Currency, type InstrumentAsset, type InstrumentOptionDTO, type InvestmentClass, type InvestmentMovementDTO, type ManualAssetCreateDTO, type ManualAssetDTO, type ManualAssetType,
  type ManualAssetUpdateDTO, type NetWorthDTO, type NetWorthItemDTO, type NetWorthMonthDTO, type NetWorthTotals,
} from "@ledgerly/shared";
import { formatQuantity, parseQuantityInput, quantityValue, type InstrumentPriceQuery } from "./instruments.js";
import { formatMoneyInput, parseMoneyInput } from "./moneyInput.js";

export type AssetOrigin = "tenia" | "ahora";

export interface AssetDraft {
  nombre: string;
  tipo: ManualAssetType;
  moneda: Currency;
  monto: string;
  fecha: string;
  clase: InvestmentClass | null;
  origen: AssetOrigin;
  instrumento: InstrumentOptionDTO | null;
  cantidad: string;
  cantidadEditada: boolean;
  cantidadInicial: string;
}

export interface DraftDates {
  today: string;
  yearStart: string;
}

export type AssetRequest =
  | { kind: "create"; body: ManualAssetCreateDTO }
  | { kind: "update"; id: string; body: ManualAssetUpdateDTO };

export type NetWorthSerieId = "Activos" | "Pasivos" | "Patrimonio neto";

export interface NetWorthChartPoint {
  x: string;
  y: number;
}

export interface NetWorthChartSerie {
  id: NetWorthSerieId;
  data: NetWorthChartPoint[];
}

export interface ItemsBySide {
  activos: NetWorthItemDTO[];
  pasivos: NetWorthItemDTO[];
}

interface ChartSerieKeys {
  id: NetWorthSerieId;
  keys: Record<Currency, keyof NetWorthTotals>;
}

export const ASSET_TYPE_LABELS: Record<ManualAssetType, string> = {
  cuenta: "Cuenta",
  ahorro: "Ahorros",
  plazo_fijo: "Plazo fijo",
  inversion: "Inversiones",
  inmueble: "Inmueble",
  otro: "Otro",
};

export const ASSET_TYPES: ManualAssetType[] = ["cuenta", "ahorro", "plazo_fijo", "inversion", "inmueble", "otro"];

export const ASSET_ORIGIN_LABELS: Record<AssetOrigin, string> = {
  tenia: "Ya la tenía al empezar el año",
  ahora: "La pongo ahora",
};

export const ASSET_ORIGINS: AssetOrigin[] = ["tenia", "ahora"];

const INVESTMENT: ManualAssetType = "inversion";

export const ASSET_NAME_MAX_LENGTH = 60;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const CHART_SERIES: ChartSerieKeys[] = [
  { id: "Activos", keys: { ARS: "activosArs", USD: "activosUsd" } },
  { id: "Pasivos", keys: { ARS: "pasivosArs", USD: "pasivosUsd" } },
  { id: "Patrimonio neto", keys: { ARS: "netoArs", USD: "netoUsd" } },
];

export function isAssetType(value: string): value is ManualAssetType {
  return Object.hasOwn(ASSET_TYPE_LABELS, value);
}

export function isAssetOrigin(value: unknown): value is AssetOrigin {
  return value === "tenia" || value === "ahora";
}

export function isCurrency(value: unknown): value is Currency {
  return value === "ARS" || value === "USD";
}

export function itemsBySide(items: NetWorthItemDTO[]): ItemsBySide {
  return {
    activos: items.filter((item) => item.lado === "activo"),
    pasivos: items.filter((item) => item.lado === "pasivo"),
  };
}

export function latestValuation(asset: ManualAssetDTO): AssetValuationDTO | null {
  return asset.valuaciones.reduce<AssetValuationDTO | null>(
    (latest, valuacion) => (!latest || valuacion.fecha > latest.fecha ? valuacion : latest),
    null,
  );
}

export function movementsNewestFirst(asset: ManualAssetDTO): InvestmentMovementDTO[] {
  return [...asset.movimientos].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function valuationsNewestFirst(asset: ManualAssetDTO): AssetValuationDTO[] {
  return [...asset.valuaciones].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function draftWithQuantityReset(
  draft: AssetDraft,
  patch: Partial<Pick<AssetDraft, "fecha" | "moneda" | "origen">>,
): AssetDraft {
  return { ...draft, ...patch, cantidadEditada: false };
}

export function draftWithOrigin(draft: AssetDraft, origen: AssetOrigin, dates: DraftDates): AssetDraft {
  return draftWithQuantityReset(draft, { origen, fecha: origen === "tenia" ? dates.yearStart : dates.today });
}

export const editQuantity = (draft: AssetDraft, texto: string): AssetDraft => ({
  ...draft, cantidad: texto, cantidadEditada: true,
});

export function draftWithInstrument(draft: AssetDraft, instrumento: InstrumentOptionDTO | null): AssetDraft {
  const nombre = draft.nombre.trim();
  const followsTicker = nombre === "" || nombre === draft.instrumento?.ticker;
  return {
    ...draft,
    instrumento,
    cantidad: "",
    cantidadEditada: false,
    nombre: followsTicker ? (instrumento?.ticker ?? "") : draft.nombre,
  };
}

export function draftWithClase(draft: AssetDraft, clase: InvestmentClass | null): AssetDraft {
  const next = { ...draft, clase };
  const keepsInstrument = clase !== null && draft.instrumento !== null
    && INSTRUMENT_SOURCES_BY_CLASS[clase].includes(draft.instrumento.fuente);
  return keepsInstrument ? next : draftWithInstrument(next, null);
}

export function draftWithTipo(draft: AssetDraft, tipo: ManualAssetType, dates: DraftDates, isNew: boolean): AssetDraft {
  if (tipo !== INVESTMENT) return draftWithInstrument({ ...draft, tipo, clase: null }, null);
  const next = { ...draft, tipo };
  return isNew && draft.tipo !== INVESTMENT ? draftWithOrigin(next, "tenia", dates) : next;
}

export function assetDraftFrom(asset: ManualAssetDTO | null, dates: DraftDates, presetTipo?: ManualAssetType): AssetDraft {
  if (!asset) {
    const empty: AssetDraft = {
      nombre: "", tipo: "cuenta", moneda: "ARS", monto: "", fecha: dates.today, clase: null, origen: "tenia",
      instrumento: null, cantidad: "", cantidadEditada: false, cantidadInicial: "",
    };
    return presetTipo ? draftWithTipo(empty, presetTipo, dates, true) : empty;
  }
  const ultima = latestValuation(asset);
  return {
    nombre: asset.nombre,
    tipo: asset.tipo,
    moneda: asset.moneda,
    monto: ultima ? formatMoneyInput(ultima.monto) : "",
    fecha: dates.today,
    clase: asset.clase,
    origen: "tenia",
    instrumento: null,
    cantidad: "",
    cantidadEditada: false,
    cantidadInicial: isInstrumentAsset(asset)
      ? formatQuantity(asset.instrumento.cantidadInicial, asset.instrumento.fuente)
      : "",
  };
}

const isValidName = (nombre: string): boolean => nombre !== "" && nombre.length <= ASSET_NAME_MAX_LENGTH;

const isValidDate = (fecha: string, today: string): boolean => ISO_DATE.test(fecha) && fecha <= today;

const updateBody = (
  draft: AssetDraft,
  asset: ManualAssetDTO,
  nombre: string,
  valuacion: AssetValuationDTO,
  today: string,
): ManualAssetUpdateDTO => {
  const ultima = latestValuation(asset);
  const valuacionCambio = ultima?.monto !== valuacion.monto || valuacion.fecha !== today;
  return {
    ...(nombre !== asset.nombre ? { nombre } : {}),
    ...(draft.tipo !== asset.tipo ? { tipo: draft.tipo } : {}),
    ...(draft.tipo === INVESTMENT && draft.clase !== null && draft.clase !== asset.clase ? { clase: draft.clase } : {}),
    ...(valuacionCambio ? { valuacion } : {}),
  };
};

const instrumentUpdateBody = (
  asset: InstrumentAsset,
  nombre: string,
  cantidadInicial: number,
): ManualAssetUpdateDTO => ({
  ...(nombre !== asset.nombre ? { nombre } : {}),
  ...(cantidadInicial !== asset.instrumento.cantidadInicial ? { cantidadInicial } : {}),
});

const createBody = (
  draft: AssetDraft,
  nombre: string,
  valuacion: AssetValuationDTO,
  cantidad: number | null,
): ManualAssetCreateDTO | null => {
  const base = { nombre, tipo: draft.tipo, moneda: draft.moneda };
  if (draft.tipo !== INVESTMENT || draft.clase === null) return { ...base, valuacion };
  const aporte = draft.origen === "ahora" ? { aporteInicial: true } : {};
  if (draft.instrumento === null) return { ...base, clase: draft.clase, ...aporte, valuacion };
  if (cantidad === null) return null;
  const { ticker, fuente } = draft.instrumento;
  return { ...base, clase: draft.clase, ...aporte, valuacion, instrumento: { ticker, fuente, cantidad } };
};

export function assetPriceQuery(draft: AssetDraft, today: string): InstrumentPriceQuery | null {
  if (draft.instrumento === null || !isValidDate(draft.fecha, today)) return null;
  return { fuente: draft.instrumento.fuente, ticker: draft.instrumento.ticker, fecha: draft.fecha, moneda: draft.moneda };
}

const instrumentAssetRequest = (draft: AssetDraft, asset: InstrumentAsset, nombre: string): AssetRequest | null => {
  const cantidadInicial = parseQuantityInput(draft.cantidadInicial, asset.instrumento.fuente);
  if (cantidadInicial === null || cantidadInicial < 0) return null;
  const body = instrumentUpdateBody(asset, nombre, cantidadInicial);
  return Object.keys(body).length > 0 ? { kind: "update", id: asset.id, body } : null;
};

export function assetRequest(
  draft: AssetDraft,
  asset: ManualAssetDTO | null,
  today: string,
  propuesta: number | null,
): AssetRequest | null {
  const nombre = draft.nombre.trim();
  if (!isValidName(nombre)) return null;
  if (asset && isInstrumentAsset(asset)) return instrumentAssetRequest(draft, asset, nombre);
  const monto = parseMoneyInput(draft.monto);
  if (monto === null || !isValidDate(draft.fecha, today)) return null;
  if (draft.tipo === INVESTMENT && draft.clase === null) return null;
  const valuacion = { fecha: draft.fecha, monto };
  if (!asset) {
    const cantidad = draft.instrumento === null
      ? null
      : quantityValue(draft.cantidadEditada, draft.cantidad, propuesta, draft.instrumento.fuente);
    const body = createBody(draft, nombre, valuacion, cantidad);
    return body ? { kind: "create", body } : null;
  }
  const body = updateBody(draft, asset, nombre, valuacion, today);
  return Object.keys(body).length > 0 ? { kind: "update", id: asset.id, body } : null;
}

export function netWorthChartSeries(months: NetWorthMonthDTO[], currency: Currency): NetWorthChartSerie[] {
  return CHART_SERIES.map(({ id, keys }) => ({
    id,
    data: months.map((month) => ({ x: month.periodo, y: month[keys[currency]] })),
  }));
}

export function missingPropertyHint(data: NetWorthDTO): boolean {
  const hasMortgage = data.items.some((item) => item.fuente === "hipoteca");
  const hasProperty = data.activosManuales.some((asset) => asset.tipo === "inmueble");
  return hasMortgage && !hasProperty;
}
