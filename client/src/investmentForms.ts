import type {
  AssetValuationDTO, Currency, InvestmentMovementCreateDTO, InvestmentMovementType, ManualAssetDTO, ManualAssetUpdateDTO,
} from "@ledgerly/shared";
import { formatMoney } from "./format.js";
import { classLabel } from "./investments.js";
import { formatMoneyInput, parseMoneyInput } from "./moneyInput.js";
import { latestValuation, valuationsNewestFirst } from "./netWorth.js";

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

export interface ValuationRow {
  fecha: string;
  monto: number;
  borrable: boolean;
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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (fecha: string, today: string): boolean => ISO_DATE.test(fecha) && fecha <= today;

const findAsset = (assets: ManualAssetDTO[], assetId: string): ManualAssetDTO | undefined =>
  assets.find(({ id }) => id === assetId);

const defaultAssetId = (assets: ManualAssetDTO[], assetId?: string): string =>
  assetId ?? (assets.length === 1 ? assets[0].id : "");

export const isMovementType = (value: unknown): value is InvestmentMovementType => value === "aporte" || value === "retiro";

export const investmentOptions = (assets: ManualAssetDTO[]): InvestmentOption[] =>
  assets.map(({ id, nombre, clase, moneda }) => ({ id, label: `${nombre} · ${classLabel(clase)} · ${moneda}` }));

export const currencyOf = (assets: ManualAssetDTO[], assetId: string): Currency =>
  findAsset(assets, assetId)?.moneda ?? "ARS";

export const movementDraftFrom = (assets: ManualAssetDTO[], today: string, assetId?: string): MovementDraft => ({
  assetId: defaultAssetId(assets, assetId),
  tipo: "aporte",
  fecha: today,
  monto: "",
  valor: "",
});

export function movementRequest(draft: MovementDraft, today: string): MovementRequest | null {
  const monto = parseMoneyInput(draft.monto);
  const valor = draft.valor.trim() === "" ? undefined : parseMoneyInput(draft.valor);
  if (draft.assetId === "" || monto === null || monto <= 0 || valor === null || !isValidDate(draft.fecha, today)) return null;
  return {
    id: draft.assetId,
    body: { fecha: draft.fecha, tipo: draft.tipo, monto, ...(valor === undefined ? {} : { valor }) },
  };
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
  return valuationsNewestFirst(asset).map(({ fecha, monto }) => ({ fecha, monto, borrable }));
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
