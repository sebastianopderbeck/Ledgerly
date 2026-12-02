import { useState } from "react";
import { useDeleteAssetValuation } from "../api/hooks.js";
import type { ValuationRow } from "../investmentForms.js";

export interface ValuationDeletionState {
  pending: ValuationRow | null;
  deleting: boolean;
  error: Error | null;
  askDelete: (fecha: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
  reset: () => void;
}

export const useValuationDeletion = (
  assetId: string,
  rows: ValuationRow[],
  onDeleted: (borrada: ValuationRow) => void,
): ValuationDeletionState => {
  const [pendingFecha, setPendingFecha] = useState<string | null>(null);
  const { mutate, reset, isPending: deleting, error } = useDeleteAssetValuation();
  const pending = rows.find(({ fecha }) => fecha === pendingFecha) ?? null;

  const askDelete = (fecha: string) => setPendingFecha(fecha);
  const cancelDelete = () => setPendingFecha(null);
  const confirmDelete = () => {
    if (pending === null) return;
    mutate({ id: assetId, fecha: pending.fecha }, { onSuccess: () => onDeleted(pending) });
    setPendingFecha(null);
  };

  return { pending, deleting, error, askDelete, cancelDelete, confirmDelete, reset };
};
