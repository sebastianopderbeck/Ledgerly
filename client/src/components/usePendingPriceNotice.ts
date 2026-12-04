import { useCallback, useState } from "react";
import type { ManualAssetDTO } from "@ledgerly/shared";

export interface PendingPriceNotice {
  open: boolean;
  notify: (asset: ManualAssetDTO) => void;
  close: () => void;
}

export const usePendingPriceNotice = (): PendingPriceNotice => {
  const [open, setOpen] = useState(false);

  const notify = useCallback((asset: ManualAssetDTO) => setOpen(asset.instrumento?.pendiente === true), []);
  const close = useCallback(() => setOpen(false), []);

  return { open, notify, close };
};
