import { useCallback, useMemo, useState } from "react";
import type { Currency, InvestmentsDTO, ManualAssetDTO, MonthlyArsDTO } from "@ledgerly/shared";
import { useCashFlow, useInflation, useInvestments, useTradingFlows } from "../api/hooks.js";
import { usePendingPriceNotice, type PendingPriceNotice } from "../components/usePendingPriceNotice.js";
import { useGlobalFilters } from "../filters/useGlobalFilters.js";
import {
  bridgeSteps, fundingSummary, investmentPeriod, investmentYears, periodInflation, yearStartOf, type BridgeStep,
  type FundingSummary,
} from "../investments.js";
import { todayIso } from "../isoDate.js";
import { manualValueAssets } from "../instruments.js";

interface ValueSheetTarget {
  open: boolean;
  assetId: string | undefined;
}

export interface InvestmentsPageState {
  data: InvestmentsDTO | null | undefined;
  isLoading: boolean;
  error: Error | null;
  assets: ManualAssetDTO[];
  currency: Currency;
  today: string;
  yearStart: string;
  yearOptions: string[];
  funding: FundingSummary | null;
  steps: BridgeStep[];
  inflacion: number | null;
  movementOpen: boolean;
  valueTarget: ValueSheetTarget;
  openMovement: () => void;
  closeMovement: () => void;
  canRecordValue: boolean;
  priceNotice: PendingPriceNotice;
  openValue: (assetId?: string) => void;
  closeValue: () => void;
}

const NO_ASSETS: ManualAssetDTO[] = [];
const NO_FLOWS: MonthlyArsDTO[] = [];
const CLOSED_VALUE: ValueSheetTarget = { open: false, assetId: undefined };

export const useInvestmentsPage = (): InvestmentsPageState => {
  const { yearSelection, currency } = useGlobalFilters();
  const today = todayIso();
  const period = useMemo(() => investmentPeriod(yearSelection, today), [yearSelection, today]);
  const { data, isLoading, error } = useInvestments(period);
  const { data: cashFlow } = useCashFlow();
  const { data: tradingFlows } = useTradingFlows();
  const { data: inflation } = useInflation();
  const [movementOpen, setMovementOpen] = useState(false);
  const [valueTarget, setValueTarget] = useState<ValueSheetTarget>(CLOSED_VALUE);

  const assets = data?.activos ?? NO_ASSETS;
  const funding = useMemo(
    () => (data
      ? fundingSummary(cashFlow?.meses ?? [], data.desde, data.hasta, data.total.aportesPorMes, tradingFlows?.porMes ?? NO_FLOWS)
      : null),
    [data, cashFlow, tradingFlows],
  );
  const steps = useMemo(() => (data ? bridgeSteps(data.total, currency) : []), [data, currency]);
  const inflacion = data && inflation ? periodInflation(inflation, data.desde, data.hasta) : null;
  const yearOptions = useMemo(() => investmentYears(assets), [assets]);

  const priceNotice = usePendingPriceNotice();
  const canRecordValue = useMemo(() => manualValueAssets(assets).length > 0, [assets]);

  const openMovement = useCallback(() => setMovementOpen(true), []);
  const closeMovement = useCallback(() => setMovementOpen(false), []);
  const openValue = useCallback((assetId?: string) => setValueTarget({ open: true, assetId }), []);
  const closeValue = useCallback(() => setValueTarget(CLOSED_VALUE), []);

  return {
    data, isLoading, error, assets, currency, today, yearStart: yearStartOf(yearSelection, today), yearOptions,
    funding, steps, inflacion, movementOpen, valueTarget, canRecordValue, priceNotice, openMovement, closeMovement, openValue, closeValue,
  };
};
