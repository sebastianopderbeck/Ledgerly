import { useMemo, useState } from "react";
import type { Currency, InvestmentMovementDTO, InvestmentMovementType, ManualAssetDTO } from "@ledgerly/shared";
import {
  currencyOf, investmentOptions, movementCorrectionDraft, movementDraftFrom, movementFormAfterDeletion, movementRequest,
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
  setAssetId: (assetId: string) => void;
  setTipo: (tipo: InvestmentMovementType) => void;
  setFecha: (fecha: string) => void;
  setMonto: (monto: string) => void;
  setValor: (valor: string) => void;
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
  const request = useMemo(() => movementRequest(draft, today, assets, null), [draft, today, assets]);
  const updateRequest = useMemo(
    () => (corrigiendo ? movementUpdateRequest(draft, today, corrigiendo.id, assets, null) : null),
    [draft, today, corrigiendo, assets],
  );
  const movimientos = useMemo(() => movementRows(assets, draft.assetId), [assets, draft.assetId]);

  const setField = <Field extends keyof MovementDraft>(field: Field) => (value: MovementDraft[Field]) =>
    setForm((current) => ({ ...current, draft: { ...current.draft, [field]: value } }));

  const setAssetId = (id: string) => setForm((current) => (current.corrigiendo
    ? { draft: movementDraftFrom(assets, today, id), corrigiendo: null }
    : { ...current, draft: { ...current.draft, assetId: id } }));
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
    setAssetId,
    setTipo: setField("tipo"),
    setFecha: setField("fecha"),
    setMonto: setField("monto"),
    setValor: setField("valor"),
    startCorrection,
    cancelCorrection,
    forgetMovement,
  };
};
