import { useMemo, useState } from "react";
import type { Currency, ManualAssetDTO } from "@ledgerly/shared";
import {
  currencyOf, investmentOptions, valueDraftFrom, valueRequest, type InvestmentOption, type ValueDraft, type ValueRequest,
} from "../investmentForms.js";

export interface InvestmentValueFormState {
  draft: ValueDraft;
  options: InvestmentOption[];
  currency: Currency;
  request: ValueRequest | null;
  setAssetId: (assetId: string) => void;
  setFecha: (fecha: string) => void;
  setValor: (valor: string) => void;
}

export const useInvestmentValueForm = (assets: ManualAssetDTO[], today: string, assetId?: string): InvestmentValueFormState => {
  const [draft, setDraft] = useState<ValueDraft>(() => valueDraftFrom(assets, today, assetId));
  const options = useMemo(() => investmentOptions(assets), [assets]);
  const request = useMemo(() => valueRequest(draft, today), [draft, today]);

  const setAssetId = (id: string) => setDraft((current) => ({ ...valueDraftFrom(assets, today, id), fecha: current.fecha }));
  const setFecha = (fecha: string) => setDraft((current) => ({ ...current, fecha }));
  const setValor = (valor: string) => setDraft((current) => ({ ...current, valor }));

  return { draft, options, currency: currencyOf(assets, draft.assetId), request, setAssetId, setFecha, setValor };
};
