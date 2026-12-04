import { useMemo, useState } from "react";
import type {
  Currency, InstrumentOptionDTO, InstrumentPriceDTO, InvestmentClass, ManualAssetDTO, ManualAssetType,
} from "@ledgerly/shared";
import { useInstrumentOptions, useInstrumentPrice } from "../api/hooks.js";
import { isMissingPriceError, proposedQuantity, quantityInput } from "../instruments.js";
import { parseMoneyInput } from "../moneyInput.js";
import {
  assetDraftFrom, assetPriceQuery, assetRequest, draftWithClase, draftWithInstrument, draftWithOrigin,
  draftWithQuantityReset, draftWithTipo, editQuantity, type AssetDraft, type AssetOrigin, type AssetRequest,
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
  setInstrumento: (instrumento: InstrumentOptionDTO | null) => void;
  setCantidad: (texto: string) => void;
  setCantidadInicial: (texto: string) => void;
  instrumentOptions: InstrumentOptionDTO[];
  optionsLoading: boolean;
  quote: InstrumentPriceDTO | undefined;
  quoteError: string | null;
  propuesta: number | null;
  quantityText: string;
  request: AssetRequest | null;
}

export const useManualAssetForm = (
  asset: ManualAssetDTO | null,
  dates: DraftDates,
  presetTipo?: ManualAssetType,
): ManualAssetFormState => {
  const [draft, setDraft] = useState<AssetDraft>(() => assetDraftFrom(asset, dates, presetTipo));
  const optionsClase = asset === null ? draft.clase : null;
  const { data: instrumentOptions = [], isFetching: optionsLoading } = useInstrumentOptions(optionsClase);
  const priceQuery = useMemo(() => assetPriceQuery(draft, dates.today), [draft, dates.today]);
  const { data: quote, error: quoteFailure } = useInstrumentPrice(priceQuery);
  const quoteError = priceQuery === null ? null : quoteFailure?.message ?? null;

  const propuesta = useMemo(
    () => (draft.instrumento === null ? null : proposedQuantity(parseMoneyInput(draft.monto), quote, draft.instrumento.fuente)),
    [draft.instrumento, draft.monto, quote],
  );
  const quantityText = draft.instrumento === null
    ? ""
    : quantityInput(draft.cantidadEditada, draft.cantidad, propuesta, draft.instrumento.fuente);

  const builtRequest = useMemo(
    () => assetRequest(draft, asset, dates.today, propuesta),
    [draft, asset, dates.today, propuesta],
  );
  const missingPrice = draft.instrumento !== null && isMissingPriceError(quoteFailure);
  const request = missingPrice ? null : builtRequest;

  const setField = <Field extends keyof AssetDraft>(field: Field) => (value: AssetDraft[Field]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const setTipo = (tipo: ManualAssetType) => setDraft((current) => draftWithTipo(current, tipo, dates, asset === null));
  const setOrigen = (origen: AssetOrigin) => setDraft((current) => draftWithOrigin(current, origen, dates));
  const setMoneda = (moneda: Currency) => setDraft((current) => draftWithQuantityReset(current, { moneda }));
  const setFecha = (fecha: string) => setDraft((current) => draftWithQuantityReset(current, { fecha }));
  const setClase = (clase: InvestmentClass) => setDraft((current) => draftWithClase(current, clase));
  const setInstrumento = (instrumento: InstrumentOptionDTO | null) =>
    setDraft((current) => draftWithInstrument(current, instrumento));
  const setCantidad = (texto: string) => setDraft((current) => editQuantity(current, texto));

  return {
    draft,
    setNombre: setField("nombre"),
    setTipo,
    setMoneda,
    setMonto: setField("monto"),
    setFecha,
    setClase,
    setOrigen,
    setInstrumento,
    setCantidad,
    setCantidadInicial: setField("cantidadInicial"),
    instrumentOptions,
    optionsLoading,
    quote,
    quoteError,
    propuesta,
    quantityText,
    request,
  };
};
