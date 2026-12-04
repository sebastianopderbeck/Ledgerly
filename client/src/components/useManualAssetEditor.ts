import { useCallback, useMemo, useState } from "react";
import type { ManualAssetDTO, ManualAssetType } from "@ledgerly/shared";
import {
  useCreateManualAsset, useDeleteAssetValuation, useDeleteInvestmentMovement, useDeleteManualAsset, useUpdateManualAsset,
} from "../api/hooks.js";
import type { AssetRequest } from "../netWorth.js";

export interface ManualAssetEditorState {
  open: boolean;
  asset: ManualAssetDTO | null;
  presetTipo: ManualAssetType | undefined;
  error: string | null;
  saving: boolean;
  pendingDelete: ManualAssetDTO | null;
  openNew: () => void;
  openNewInvestment: () => void;
  openEdit: (assetId: string) => void;
  close: () => void;
  save: (request: AssetRequest) => void;
  askDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
  deleteValuation: (fecha: string) => void;
  deleteMovement: (movementId: string) => void;
}

const findAsset = (assets: ManualAssetDTO[], id: string | null): ManualAssetDTO | null =>
  (id === null ? null : assets.find((asset) => asset.id === id) ?? null);

export const useManualAssetEditor = (
  assets: ManualAssetDTO[],
  onSaved?: (asset: ManualAssetDTO) => void,
): ManualAssetEditorState => {
  const [open, setOpen] = useState(false);
  const [assetId, setAssetId] = useState<string | null>(null);
  const [presetTipo, setPresetTipo] = useState<ManualAssetType | undefined>(undefined);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const { mutate: createAsset, reset: resetCreate, isPending: creating, error: createError } = useCreateManualAsset();
  const { mutate: updateAsset, reset: resetUpdate, isPending: updating, error: updateError } = useUpdateManualAsset();
  const { mutate: deleteAsset } = useDeleteManualAsset();
  const { mutate: removeValuation, reset: resetValuation, error: valuationError } = useDeleteAssetValuation();
  const { mutate: removeMovement, reset: resetMovement, error: movementError } = useDeleteInvestmentMovement();

  const asset = useMemo(() => findAsset(assets, assetId), [assets, assetId]);
  const pendingDelete = useMemo(() => findAsset(assets, pendingDeleteId), [assets, pendingDeleteId]);
  const error = (createError ?? updateError ?? valuationError ?? movementError)?.message ?? null;

  const openWith = useCallback((id: string | null, tipo?: ManualAssetType) => {
    resetCreate();
    resetUpdate();
    resetValuation();
    resetMovement();
    setAssetId(id);
    setPresetTipo(tipo);
    setOpen(true);
  }, [resetCreate, resetUpdate, resetValuation, resetMovement]);

  const openNew = useCallback(() => openWith(null), [openWith]);
  const openNewInvestment = useCallback(() => openWith(null, "inversion"), [openWith]);
  const openEdit = useCallback((id: string) => openWith(id), [openWith]);
  const close = useCallback(() => setOpen(false), []);

  const save = useCallback((request: AssetRequest) => {
    const onSuccess = (saved: ManualAssetDTO) => {
      close();
      onSaved?.(saved);
    };
    if (request.kind === "create") {
      createAsset(request.body, { onSuccess });
      return;
    }
    updateAsset({ id: request.id, body: request.body }, { onSuccess });
  }, [createAsset, updateAsset, close, onSaved]);

  const askDelete = useCallback(() => {
    setOpen(false);
    setPendingDeleteId(assetId);
  }, [assetId]);

  const cancelDelete = useCallback(() => setPendingDeleteId(null), []);

  const confirmDelete = useCallback(() => {
    if (pendingDeleteId !== null) deleteAsset(pendingDeleteId);
    setPendingDeleteId(null);
  }, [pendingDeleteId, deleteAsset]);

  const deleteValuation = useCallback((fecha: string) => {
    if (assetId !== null) removeValuation({ id: assetId, fecha });
  }, [assetId, removeValuation]);

  const deleteMovement = useCallback((movementId: string) => {
    if (assetId !== null) removeMovement({ id: assetId, movementId });
  }, [assetId, removeMovement]);

  return {
    open, asset, presetTipo, error, saving: creating || updating, pendingDelete,
    openNew, openNewInvestment, openEdit, close, save, askDelete, cancelDelete, confirmDelete, deleteValuation, deleteMovement,
  };
};
