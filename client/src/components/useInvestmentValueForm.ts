import { useMemo, useState } from "react";
import type { AssetValuationDTO, Currency, ManualAssetDTO } from "@ledgerly/shared";
import {
  correctionDraft, currencyOf, formAfterDeletion, investmentOptions, valuationRows, valueDraftFrom, valueRequest,
  type InvestmentOption, type ValuationRow, type ValueDraft, type ValueForm, type ValueRequest,
} from "../investmentForms.js";

export interface InvestmentValueFormState {
  draft: ValueDraft;
  options: InvestmentOption[];
  currency: Currency;
  request: ValueRequest | null;
  valuaciones: ValuationRow[];
  corrigiendo: string | null;
  setAssetId: (assetId: string) => void;
  setFecha: (fecha: string) => void;
  setValor: (valor: string) => void;
  startCorrection: (fecha: string) => void;
  cancelCorrection: () => void;
  forgetValuation: (borrada: AssetValuationDTO) => void;
}

export const useInvestmentValueForm = (assets: ManualAssetDTO[], today: string, assetId?: string): InvestmentValueFormState => {
  const [form, setForm] = useState<ValueForm>(() => ({ draft: valueDraftFrom(assets, today, assetId), corrigiendo: null }));
  const { draft, corrigiendo } = form;
  const options = useMemo(() => investmentOptions(assets), [assets]);
  const request = useMemo(() => valueRequest(draft, today), [draft, today]);
  const valuaciones = useMemo(() => valuationRows(assets, draft.assetId), [assets, draft.assetId]);

  const setDraft = (change: (current: ValueDraft) => ValueDraft) =>
    setForm((current) => ({ ...current, draft: change(current.draft) }));

  const setAssetId = (id: string) => setForm((current) => ({
    draft: { ...valueDraftFrom(assets, today, id), fecha: current.corrigiendo === null ? current.draft.fecha : today },
    corrigiendo: null,
  }));
  const setFecha = (fecha: string) => setDraft((current) => ({ ...current, fecha }));
  const setValor = (valor: string) => setDraft((current) => ({ ...current, valor }));
  const startCorrection = (fecha: string) => {
    const valuacion = valuaciones.find((row) => row.fecha === fecha);
    if (valuacion) setForm({ draft: correctionDraft(draft.assetId, valuacion), corrigiendo: fecha });
  };
  const cancelCorrection = () => setForm({ draft: valueDraftFrom(assets, today, draft.assetId), corrigiendo: null });
  const forgetValuation = (borrada: AssetValuationDTO) =>
    setForm((current) => formAfterDeletion(current, assets, today, borrada));

  return {
    draft, options, currency: currencyOf(assets, draft.assetId), request, valuaciones, corrigiendo,
    setAssetId, setFecha, setValor, startCorrection, cancelCorrection, forgetValuation,
  };
};
