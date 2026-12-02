import type { Currency, ManualAssetDTO } from "@ledgerly/shared";
import { useUpdateManualAsset } from "../api/hooks.js";
import type { InvestmentOption, ValuationRow, ValueDraft, ValueRequest } from "../investmentForms.js";
import { useInvestmentValueForm } from "./useInvestmentValueForm.js";
import { useValuationDeletion } from "./useValuationDeletion.js";

export interface InvestmentValueSheetState {
  draft: ValueDraft;
  options: InvestmentOption[];
  currency: Currency;
  request: ValueRequest | null;
  valuaciones: ValuationRow[];
  corrigiendo: string | null;
  pending: ValuationRow | null;
  saving: boolean;
  deleting: boolean;
  error: Error | null;
  setFecha: (fecha: string) => void;
  setValor: (valor: string) => void;
  selectAsset: (assetId: string) => void;
  correct: (fecha: string) => void;
  cancelCorrection: () => void;
  save: () => void;
  askDelete: (fecha: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export const useInvestmentValueSheet = (
  assets: ManualAssetDTO[],
  today: string,
  assetId: string | undefined,
  onSaved: () => void,
): InvestmentValueSheetState => {
  const {
    draft, options, currency, request, valuaciones, corrigiendo, setAssetId, setFecha, setValor, startCorrection,
    cancelCorrection, forgetValuation,
  } = useInvestmentValueForm(assets, today, assetId);
  const { mutate, reset: resetSave, isPending: saving, error: saveError } = useUpdateManualAsset();
  const {
    pending, deleting, error: deleteError, askDelete, cancelDelete, confirmDelete, reset: resetDelete,
  } = useValuationDeletion(draft.assetId, valuaciones, forgetValuation);

  const startingFresh = <Args extends unknown[]>(action: (...args: Args) => void) => (...args: Args) => {
    if (!saving) resetSave();
    if (!deleting) resetDelete();
    action(...args);
  };
  const saveRequest = () => {
    if (request) mutate(request, { onSuccess: onSaved });
  };

  return {
    draft, options, currency, request, valuaciones, corrigiendo, pending, saving, deleting,
    error: saveError ?? deleteError,
    setFecha,
    setValor,
    selectAsset: startingFresh(setAssetId),
    correct: startingFresh(startCorrection),
    cancelCorrection: startingFresh(cancelCorrection),
    save: startingFresh(saveRequest),
    askDelete: startingFresh(askDelete),
    cancelDelete,
    confirmDelete,
  };
};
