import {
  isInstrumentAsset,
  type AssetValuationDTO, type Currency, type InstrumentAsset, type InstrumentPriceDTO, type InvestmentMovementCreateDTO, type InvestmentMovementDTO,
  type InvestmentMovementType, type InvestmentMovementUpdateDTO, type ManualAssetDTO, type ManualAssetUpdateDTO,
} from "@ledgerly/shared";
import { formatMoney } from "./format.js";
import {
  formatQuantity, holdingHint, manualValueAssets, quantityValue, quoteHint, type InstrumentPriceQuery,
} from "./instruments.js";
import { classLabel } from "./investments.js";
import { formatMoneyInput, parseMoneyInput } from "./moneyInput.js";
import { latestValuation, movementsNewestFirst, valuationsNewestFirst } from "./netWorth.js";

export interface InvestmentOption {
  id: string;
  label: string;
}

export interface MovementDraft {
  assetId: string;
  tipo: InvestmentMovementType;
  fecha: string;
  monto: string;
  valor: string;
  cantidad: string;
  cantidadEditada: boolean;
}

export interface ValueDraft {
  assetId: string;
  fecha: string;
  valor: string;
}

export interface ValueForm {
  draft: ValueDraft;
  corrigiendo: string | null;
}

export interface RowLabels {
  label: string;
  correctLabel: string;
  deleteLabel: string;
}

export interface ValuationRow extends RowLabels {
  fecha: string;
  monto: number;
  borrable: boolean;
}

export interface MovementRow extends InvestmentMovementDTO, RowLabels {
  detalle: string;
}

export interface MovementForm {
  draft: MovementDraft;
  corrigiendo: InvestmentMovementDTO | null;
}

export interface MovementUpdateRequest {
  id: string;
  movementId: string;
  body: InvestmentMovementUpdateDTO;
}

export interface MovementRequest {
  id: string;
  body: InvestmentMovementCreateDTO;
}

export interface ValueRequest {
  id: string;
  body: ManualAssetUpdateDTO;
}

export const MOVEMENT_TYPE_LABELS: Record<InvestmentMovementType, string> = { aporte: "Aporte", retiro: "Retiro" };

export const MOVEMENT_TYPES: InvestmentMovementType[] = ["aporte", "retiro"];

export const AMOUNT_LABELS: Record<Currency, string> = { ARS: "Monto en pesos", USD: "Monto en dólares" };

export const VALUE_LABELS: Record<Currency, string> = { ARS: "Valor en pesos", USD: "Valor en dólares" };

export const VALUE_AFTER_LABEL = "Valor de la inversión después del aporte";

export const MOVEMENT_SHEET_TITLE = "Anotar aporte o retiro";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (fecha: string, today: string): boolean => ISO_DATE.test(fecha) && fecha <= today;

const findAsset = (assets: ManualAssetDTO[], assetId: string): ManualAssetDTO | undefined =>
  assets.find(({ id }) => id === assetId);

const defaultAssetId = (assets: ManualAssetDTO[], assetId?: string): string =>
  assetId ?? (assets.length === 1 ? assets[0].id : "");

export const isMovementType = (value: unknown): value is InvestmentMovementType => value === "aporte" || value === "retiro";

export const investmentOptions = (assets: ManualAssetDTO[]): InvestmentOption[] =>
  assets.map(({ id, nombre, clase, moneda }) => ({ id, label: `${nombre} · ${classLabel(clase)} · ${moneda}` }));

export const valueOptions = (assets: ManualAssetDTO[]): InvestmentOption[] =>
  investmentOptions(manualValueAssets(assets));

export const currencyOf = (assets: ManualAssetDTO[], assetId: string): Currency =>
  findAsset(assets, assetId)?.moneda ?? "ARS";

export const movementDraftFrom = (assets: ManualAssetDTO[], today: string, assetId?: string): MovementDraft => ({
  assetId: defaultAssetId(assets, assetId),
  tipo: "aporte",
  fecha: today,
  monto: "",
  valor: "",
  cantidad: "",
  cantidadEditada: false,
});

export const movementDraftWithQuantityReset = (
  draft: MovementDraft,
  patch: Partial<Pick<MovementDraft, "fecha" | "assetId">>,
): MovementDraft => ({ ...draft, ...patch, cantidadEditada: false });

export const editMovementQuantity = (draft: MovementDraft, texto: string): MovementDraft => ({
  ...draft, cantidad: texto, cantidadEditada: true,
});

export function movementPriceQuery(draft: MovementDraft, assets: ManualAssetDTO[], today: string): InstrumentPriceQuery | null {
  const asset = findAsset(assets, draft.assetId);
  if (!asset || !isInstrumentAsset(asset) || !isValidDate(draft.fecha, today)) return null;
  const { fuente, ticker } = asset.instrumento;
  return { fuente, ticker, fecha: draft.fecha, moneda: asset.moneda };
}

export function instrumentAssetOf(assets: ManualAssetDTO[], assetId: string): InstrumentAsset | null {
  const asset = findAsset(assets, assetId);
  return asset && isInstrumentAsset(asset) ? asset : null;
}

export function movementQuantityHint(
  asset: InstrumentAsset,
  tipo: InvestmentMovementType,
  fecha: string,
  quote: InstrumentPriceDTO | undefined,
  corrigiendoId: string | null = null,
): string {
  const withoutCorrected: InstrumentAsset = {
    ...asset,
    movimientos: asset.movimientos.filter(({ id }) => id !== corrigiendoId),
  };
  const parts = [
    ...(quote ? [quoteHint(quote, asset.moneda)] : []),
    ...(tipo === "retiro" ? [holdingHint(withoutCorrected, fecha)] : []),
  ];
  return parts.join(" · ");
}

export function movementRequest(
  draft: MovementDraft,
  today: string,
  assets: ManualAssetDTO[],
  propuesta: number | null,
): MovementRequest | null {
  const monto = parseMoneyInput(draft.monto);
  if (draft.assetId === "" || monto === null || monto <= 0 || !isValidDate(draft.fecha, today)) return null;
  const asset = findAsset(assets, draft.assetId);
  const base = { fecha: draft.fecha, tipo: draft.tipo, monto };
  if (asset && isInstrumentAsset(asset)) {
    const cantidad = quantityValue(draft.cantidadEditada, draft.cantidad, propuesta, asset.instrumento.fuente);
    return cantidad === null ? null : { id: draft.assetId, body: { ...base, cantidad } };
  }
  const valor = draft.valor.trim() === "" ? undefined : parseMoneyInput(draft.valor);
  if (valor === null) return null;
  return { id: draft.assetId, body: { ...base, ...(valor === undefined ? {} : { valor }) } };
}

export function valueDraftFrom(assets: ManualAssetDTO[], today: string, assetId?: string): ValueDraft {
  const id = defaultAssetId(assets, assetId);
  const asset = findAsset(assets, id);
  const ultima = asset ? latestValuation(asset) : null;
  return { assetId: id, fecha: today, valor: ultima ? formatMoneyInput(ultima.monto) : "" };
}

export function valueRequest(draft: ValueDraft, today: string): ValueRequest | null {
  const monto = parseMoneyInput(draft.valor);
  if (draft.assetId === "" || monto === null || !isValidDate(draft.fecha, today)) return null;
  return { id: draft.assetId, body: { valuacion: { fecha: draft.fecha, monto } } };
}

export function valuationRows(assets: ManualAssetDTO[], assetId: string): ValuationRow[] {
  const asset = findAsset(assets, assetId);
  if (!asset) return [];
  const borrable = asset.valuaciones.length > 1;
  return valuationsNewestFirst(asset).map(({ fecha, monto }) => ({
    fecha,
    monto,
    borrable,
    label: `${fecha} · ${formatMoney(monto, asset.moneda)}`,
    correctLabel: `corregir valor del ${fecha}`,
    deleteLabel: `borrar valor del ${fecha}`,
  }));
}

export const correctionDraft = (assetId: string, { fecha, monto }: AssetValuationDTO): ValueDraft => ({
  assetId, fecha, valor: formatMoneyInput(monto),
});

export const correctionTitle = (fecha: string): string => `Corregir valor del ${fecha}`;

export const deleteValuationMessage = ({ fecha, monto }: AssetValuationDTO, moneda: Currency): string =>
  `¿Borrar el valor del ${fecha} (${formatMoney(monto, moneda)})?`;

export function formAfterDeletion(form: ValueForm, assets: ManualAssetDTO[], today: string, borrada: AssetValuationDTO): ValueForm {
  const { draft, corrigiendo } = form;
  const restantes = assets.map((asset) => (asset.id === draft.assetId
    ? { ...asset, valuaciones: asset.valuaciones.filter(({ fecha }) => fecha !== borrada.fecha) }
    : asset));
  const nuevo = valueDraftFrom(restantes, today, draft.assetId);
  if (corrigiendo === borrada.fecha) return { draft: nuevo, corrigiendo: null };
  if (corrigiendo === null && draft.valor === formatMoneyInput(borrada.monto)) return { draft: { ...draft, valor: nuevo.valor }, corrigiendo };
  return form;
}

export const movementTypeName = (tipo: InvestmentMovementType): string => MOVEMENT_TYPE_LABELS[tipo].toLowerCase();

export const movementRows = (assets: ManualAssetDTO[], assetId: string): MovementRow[] => {
  const asset = findAsset(assets, assetId);
  if (!asset) return [];
  return movementsNewestFirst(asset).map((movimiento) => {
    const { fecha, tipo, monto } = movimiento;
    const importe = formatMoney(monto, asset.moneda);
    const descripcion = `${movementTypeName(tipo)} del ${fecha} de ${importe}`;
    const cantidad = movimiento.cantidad !== null && isInstrumentAsset(asset)
      ? ` · ${formatQuantity(movimiento.cantidad, asset.instrumento.fuente)} ${asset.instrumento.ticker}`
      : "";
    return {
      ...movimiento,
      label: `${MOVEMENT_TYPE_LABELS[tipo]} · ${importe}`,
      detalle: `${fecha}${cantidad}`,
      correctLabel: `corregir ${descripcion}`,
      deleteLabel: `borrar ${descripcion}`,
    };
  });
};

export function movementCorrectionDraft(
  assetId: string,
  { fecha, tipo, monto, cantidad }: InvestmentMovementDTO,
  assets: ManualAssetDTO[],
): MovementDraft {
  const asset = findAsset(assets, assetId);
  const cantidadTexto = cantidad !== null && asset && isInstrumentAsset(asset)
    ? formatQuantity(cantidad, asset.instrumento.fuente)
    : "";
  return {
    assetId, tipo, fecha, monto: formatMoneyInput(monto), valor: "", cantidad: cantidadTexto, cantidadEditada: cantidadTexto !== "",
  };
}

export const movementCorrectionTitle = ({ fecha, tipo }: InvestmentMovementDTO): string =>
  `Corregir ${movementTypeName(tipo)} del ${fecha}`;

export const deleteMovementMessage = ({ fecha, tipo, monto }: InvestmentMovementDTO, moneda: Currency): string =>
  `¿Borrar el ${movementTypeName(tipo)} del ${fecha} (${formatMoney(monto, moneda)})?`;

export function movementUpdateRequest(
  draft: MovementDraft,
  today: string,
  movementId: string,
  assets: ManualAssetDTO[],
  propuesta: number | null,
): MovementUpdateRequest | null {
  const request = movementRequest({ ...draft, valor: "" }, today, assets, propuesta);
  return request ? { id: request.id, movementId, body: request.body } : null;
}

export const movementFormAfterDeletion = (
  form: MovementForm,
  assets: ManualAssetDTO[],
  today: string,
  borrado: InvestmentMovementDTO,
): MovementForm => (form.corrigiendo?.id === borrado.id
  ? { draft: movementDraftFrom(assets, today, form.draft.assetId), corrigiendo: null }
  : form);
