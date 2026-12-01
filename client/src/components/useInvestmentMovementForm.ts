import { useMemo, useState } from "react";
import type { Currency, InvestmentMovementType, ManualAssetDTO } from "@ledgerly/shared";
import {
  currencyOf, investmentOptions, movementDraftFrom, movementRequest, type InvestmentOption, type MovementDraft,
  type MovementRequest,
} from "../investmentForms.js";

export interface InvestmentMovementFormState {
  draft: MovementDraft;
  options: InvestmentOption[];
  currency: Currency;
  request: MovementRequest | null;
  setAssetId: (assetId: string) => void;
  setTipo: (tipo: InvestmentMovementType) => void;
  setFecha: (fecha: string) => void;
  setMonto: (monto: string) => void;
  setValor: (valor: string) => void;
}

export const useInvestmentMovementForm = (
  assets: ManualAssetDTO[],
  today: string,
  assetId?: string,
): InvestmentMovementFormState => {
  const [draft, setDraft] = useState<MovementDraft>(() => movementDraftFrom(assets, today, assetId));
  const options = useMemo(() => investmentOptions(assets), [assets]);
  const request = useMemo(() => movementRequest(draft, today), [draft, today]);

  const setField = <Field extends keyof MovementDraft>(field: Field) => (value: MovementDraft[Field]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  return {
    draft,
    options,
    currency: currencyOf(assets, draft.assetId),
    request,
    setAssetId: setField("assetId"),
    setTipo: setField("tipo"),
    setFecha: setField("fecha"),
    setMonto: setField("monto"),
    setValor: setField("valor"),
  };
};
