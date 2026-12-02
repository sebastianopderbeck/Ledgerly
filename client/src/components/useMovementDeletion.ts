import { useState } from "react";
import { useDeleteInvestmentMovement } from "../api/hooks.js";
import type { MovementRow } from "../investmentForms.js";

export interface MovementDeletionState {
  pending: MovementRow | null;
  deleting: boolean;
  error: Error | null;
  askDelete: (movementId: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
  reset: () => void;
}

export const useMovementDeletion = (
  assetId: string,
  rows: MovementRow[],
  onDeleted: (borrado: MovementRow) => void,
): MovementDeletionState => {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { mutate, reset, isPending: deleting, error } = useDeleteInvestmentMovement();
  const pending = rows.find(({ id }) => id === pendingId) ?? null;

  const askDelete = (movementId: string) => setPendingId(movementId);
  const cancelDelete = () => setPendingId(null);
  const confirmDelete = () => {
    if (pending === null) return;
    mutate({ id: assetId, movementId: pending.id }, { onSuccess: () => onDeleted(pending) });
    setPendingId(null);
  };

  return { pending, deleting, error, askDelete, cancelDelete, confirmDelete, reset };
};
