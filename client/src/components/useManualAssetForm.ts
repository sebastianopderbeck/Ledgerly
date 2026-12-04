import { useMemo, useState } from "react";
import type { Currency, InvestmentClass, ManualAssetDTO, ManualAssetType } from "@ledgerly/shared";
import {
  assetDraftFrom, assetRequest, draftWithOrigin, draftWithTipo, type AssetDraft, type AssetOrigin, type AssetRequest,
  type DraftDates,
} from "../netWorth.js";

export interface ManualAssetFormState {
  draft: AssetDraft;
  setNombre: (nombre: string) => void;
  setTipo: (tipo: ManualAssetType) => void;
  setMoneda: (moneda: Currency) => void;
  setMonto: (monto: string) => void;
  setFecha: (fecha: string) => void;
  setClase: (clase: InvestmentClass) => void;
  setOrigen: (origen: AssetOrigin) => void;
  request: AssetRequest | null;
}

export const useManualAssetForm = (
  asset: ManualAssetDTO | null,
  dates: DraftDates,
  presetTipo?: ManualAssetType,
): ManualAssetFormState => {
  const [draft, setDraft] = useState<AssetDraft>(() => assetDraftFrom(asset, dates, presetTipo));
  const request = useMemo(() => assetRequest(draft, asset, dates.today, null), [draft, asset, dates.today]);

  const setField = <Field extends keyof AssetDraft>(field: Field) => (value: AssetDraft[Field]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const setTipo = (tipo: ManualAssetType) => setDraft((current) => draftWithTipo(current, tipo, dates, asset === null));
  const setOrigen = (origen: AssetOrigin) => setDraft((current) => draftWithOrigin(current, origen, dates));

  return {
    draft,
    setNombre: setField("nombre"),
    setTipo,
    setMoneda: setField("moneda"),
    setMonto: setField("monto"),
    setFecha: setField("fecha"),
    setClase: setField("clase"),
    setOrigen,
    request,
  };
};
