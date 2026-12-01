import type { Currency, InvestmentMovementDTO, InvestmentMovementType, ManualAssetDTO } from "@ledgerly/shared";
import { useAddInvestmentMovement, useUpdateInvestmentMovement } from "../api/hooks.js";
import type { InvestmentOption, MovementDraft } from "../investmentForms.js";
import { useInvestmentMovementForm } from "./useInvestmentMovementForm.js";
import { useMovementDeletion } from "./useMovementDeletion.js";

export interface InvestmentMovementSheetState {
  draft: MovementDraft;
  options: InvestmentOption[];
  currency: Currency;
  movimientos: InvestmentMovementDTO[];
  corrigiendo: InvestmentMovementDTO | null;
  pending: InvestmentMovementDTO | null;
  canSave: boolean;
  saving: boolean;
  deleting: boolean;
  error: Error | null;
  setTipo: (tipo: InvestmentMovementType) => void;
  setFecha: (fecha: string) => void;
  setMonto: (monto: string) => void;
  setValor: (valor: string) => void;
  selectAsset: (assetId: string) => void;
  correct: (movementId: string) => void;
  cancelCorrection: () => void;
  save: () => void;
  askDelete: (movementId: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export const useInvestmentMovementSheet = (
  assets: ManualAssetDTO[],
  today: string,
  assetId: string | undefined,
  onSaved: () => void,
): InvestmentMovementSheetState => {
  const {
    draft, options, currency, request, updateRequest, movimientos, corrigiendo, setAssetId, setTipo, setFecha, setMonto,
    setValor, startCorrection, cancelCorrection, forgetMovement,
  } = useInvestmentMovementForm(assets, today, assetId);
  const { mutate: add, reset: resetAdd, isPending: adding, error: addError } = useAddInvestmentMovement();
  const { mutate: update, reset: resetUpdate, isPending: updating, error: updateError } = useUpdateInvestmentMovement();
  const {
    pending, deleting, error: deleteError, askDelete, cancelDelete, confirmDelete, reset: resetDelete,
  } = useMovementDeletion(draft.assetId, movimientos, forgetMovement);

  const startingFresh = <Args extends unknown[]>(action: (...args: Args) => void) => (...args: Args) => {
    if (!adding) resetAdd();
    if (!updating) resetUpdate();
    if (!deleting) resetDelete();
    action(...args);
  };
  const saveRequest = () => {
    if (corrigiendo) {
      if (updateRequest) update(updateRequest, { onSuccess: onSaved });
      return;
    }
    if (request) add(request, { onSuccess: onSaved });
  };

  return {
    draft, options, currency, movimientos, corrigiendo, pending, deleting,
    canSave: corrigiendo ? updateRequest !== null : request !== null,
    saving: adding || updating,
    error: addError ?? updateError ?? deleteError,
    setTipo,
    setFecha,
    setMonto,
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
