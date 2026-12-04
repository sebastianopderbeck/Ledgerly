import { useMemo, useState } from "react";
import type {
  Currency, InstrumentAsset, InvestmentMovementDTO, InvestmentMovementType, ManualAssetDTO,
} from "@ledgerly/shared";
import { useInstrumentPrice } from "../api/hooks.js";
import { proposedQuantity, quantityInput } from "../instruments.js";
import { parseMoneyInput } from "../moneyInput.js";
import {
  currencyOf, editMovementQuantity, instrumentAssetOf, investmentOptions, movementCorrectionDraft, movementDraftFrom,
  movementDraftWithQuantityReset, movementFormAfterDeletion, movementPriceQuery, movementQuantityHint, movementRequest,
  movementRows, movementUpdateRequest, type InvestmentOption, type MovementDraft, type MovementForm, type MovementRequest,
  type MovementRow, type MovementUpdateRequest,
} from "../investmentForms.js";

export interface InvestmentMovementFormState {
  draft: MovementDraft;
  options: InvestmentOption[];
  currency: Currency;
  request: MovementRequest | null;
  updateRequest: MovementUpdateRequest | null;
  movimientos: MovementRow[];
  corrigiendo: InvestmentMovementDTO | null;
  instrumentAsset: InstrumentAsset | null;
  quantityText: string;
  quantityHint: string;
  quoteError: string | null;
  quoteLoading: boolean;
  setAssetId: (assetId: string) => void;
  setTipo: (tipo: InvestmentMovementType) => void;
  setFecha: (fecha: string) => void;
  setMonto: (monto: string) => void;
  setValor: (valor: string) => void;
  setCantidad: (texto: string) => void;
  startCorrection: (movementId: string) => void;
  cancelCorrection: () => void;
  forgetMovement: (borrado: InvestmentMovementDTO) => void;
}

export const useInvestmentMovementForm = (
  assets: ManualAssetDTO[],
  today: string,
  assetId?: string,
): InvestmentMovementFormState => {
  const [form, setForm] = useState<MovementForm>(() => ({ draft: movementDraftFrom(assets, today, assetId), corrigiendo: null }));
  const { draft, corrigiendo } = form;
  const options = useMemo(() => investmentOptions(assets), [assets]);
  const instrumentAsset = useMemo(() => instrumentAssetOf(assets, draft.assetId), [assets, draft.assetId]);
  const priceQuery = useMemo(() => movementPriceQuery(draft, assets, today), [draft, assets, today]);
  const { data: quote, error: quoteFailure, isLoading: quoteLoading } = useInstrumentPrice(priceQuery);
  const quoteError = priceQuery === null ? null : quoteFailure?.message ?? null;
  const propuesta = useMemo(
    () => (instrumentAsset ? proposedQuantity(parseMoneyInput(draft.monto), quote, instrumentAsset.instrumento.fuente) : null),
    [instrumentAsset, draft.monto, quote],
  );
  const quantityText = instrumentAsset
    ? quantityInput(draft.cantidadEditada, draft.cantidad, propuesta, instrumentAsset.instrumento.fuente)
    : "";
  const quantityHint = instrumentAsset ? movementQuantityHint(instrumentAsset, draft.tipo, draft.fecha, quote, corrigiendo?.id ?? null) : "";
  const blockedByQuote = instrumentAsset !== null && (quoteError !== null || quoteLoading);
  const builtRequest = useMemo(() => movementRequest(draft, today, assets, propuesta), [draft, today, assets, propuesta]);
  const builtUpdateRequest = useMemo(
    () => (corrigiendo ? movementUpdateRequest(draft, today, corrigiendo.id, assets, propuesta) : null),
    [draft, today, corrigiendo, assets, propuesta],
  );
  const request = blockedByQuote ? null : builtRequest;
  const updateRequest = blockedByQuote ? null : builtUpdateRequest;
  const movimientos = useMemo(() => movementRows(assets, draft.assetId), [assets, draft.assetId]);

  const setField = <Field extends keyof MovementDraft>(field: Field) => (value: MovementDraft[Field]) =>
    setForm((current) => ({ ...current, draft: { ...current.draft, [field]: value } }));

  const setAssetId = (id: string) => setForm((current) => (current.corrigiendo
    ? { draft: movementDraftFrom(assets, today, id), corrigiendo: null }
    : { ...current, draft: movementDraftWithQuantityReset(current.draft, { assetId: id }) }));
  const setFecha = (fecha: string) =>
    setForm((current) => ({ ...current, draft: movementDraftWithQuantityReset(current.draft, { fecha }) }));
  const setCantidad = (texto: string) =>
    setForm((current) => ({ ...current, draft: editMovementQuantity(current.draft, texto) }));
  const startCorrection = (movementId: string) => {
    const movimiento = movimientos.find(({ id }) => id === movementId);
    if (movimiento) setForm({ draft: movementCorrectionDraft(draft.assetId, movimiento, assets), corrigiendo: movimiento });
  };
  const cancelCorrection = () => setForm({ draft: movementDraftFrom(assets, today, draft.assetId), corrigiendo: null });
  const forgetMovement = (borrado: InvestmentMovementDTO) =>
    setForm((current) => movementFormAfterDeletion(current, assets, today, borrado));

  return {
    draft,
    options,
    currency: currencyOf(assets, draft.assetId),
    request,
    updateRequest,
    movimientos,
    corrigiendo,
    instrumentAsset,
    quantityText,
    quantityHint,
    quoteError,
    quoteLoading,
    setAssetId,
    setTipo: setField("tipo"),
    setFecha,
    setMonto: setField("monto"),
    setValor: setField("valor"),
    setCantidad,
    startCorrection,
    cancelCorrection,
    forgetMovement,
  };
};
