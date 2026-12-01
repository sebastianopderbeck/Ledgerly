import { useMemo, useState } from "react";
import type { Currency, ManualAssetDTO } from "@ledgerly/shared";
import {
  correctionDraft, currencyOf, investmentOptions, valuationRows, valueDraftFrom, valueRequest, type InvestmentOption,
  type ValuationRow, type ValueDraft, type ValueRequest,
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
}

export const useInvestmentValueForm = (assets: ManualAssetDTO[], today: string, assetId?: string): InvestmentValueFormState => {
  const [draft, setDraft] = useState<ValueDraft>(() => valueDraftFrom(assets, today, assetId));
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null);
  const options = useMemo(() => investmentOptions(assets), [assets]);
  const request = useMemo(() => valueRequest(draft, today), [draft, today]);
  const valuaciones = useMemo(() => valuationRows(assets, draft.assetId), [assets, draft.assetId]);

  const setAssetId = (id: string) => {
    setCorrigiendo(null);
    setDraft((current) => ({ ...valueDraftFrom(assets, today, id), fecha: corrigiendo === null ? current.fecha : today }));
  };
  const setFecha = (fecha: string) => setDraft((current) => ({ ...current, fecha }));
  const setValor = (valor: string) => setDraft((current) => ({ ...current, valor }));
  const startCorrection = (fecha: string) => {
    const valuacion = valuaciones.find((row) => row.fecha === fecha);
    if (!valuacion) return;
    setCorrigiendo(fecha);
    setDraft(correctionDraft(draft.assetId, valuacion));
  };
  const cancelCorrection = () => {
    setCorrigiendo(null);
    setDraft(valueDraftFrom(assets, today, draft.assetId));
  };

  return {
    draft, options, currency: currencyOf(assets, draft.assetId), request, valuaciones, corrigiendo,
    setAssetId, setFecha, setValor, startCorrection, cancelCorrection,
  };
};
