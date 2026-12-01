import { useState } from "react";
import { useDeleteAssetValuation } from "../api/hooks.js";

export interface ValuationDeletionState {
  pendingFecha: string | null;
  error: Error | null;
  askDelete: (fecha: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export const useValuationDeletion = (assetId: string, onConfirm: (fecha: string) => void): ValuationDeletionState => {
  const [pendingFecha, setPendingFecha] = useState<string | null>(null);
  const { mutate, error } = useDeleteAssetValuation();

  const askDelete = (fecha: string) => setPendingFecha(fecha);
  const cancelDelete = () => setPendingFecha(null);
  const confirmDelete = () => {
    if (pendingFecha === null) return;
    onConfirm(pendingFecha);
    mutate({ id: assetId, fecha: pendingFecha });
    setPendingFecha(null);
  };

  return { pendingFecha, error, askDelete, cancelDelete, confirmDelete };
};
