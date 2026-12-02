import { useCallback, useMemo, useState } from "react";
import type { TradingDTO } from "@ledgerly/shared";
import { useTrading } from "../api/hooks.js";
import { useGlobalFilters } from "../filters/useGlobalFilters.js";
import type { YearSelection } from "../filters/globalFilters.js";
import { investmentPeriod } from "../investments.js";
import { todayIso } from "../isoDate.js";

export interface TradingPageState {
  data: TradingDTO | null | undefined;
  isLoading: boolean;
  error: Error | null;
  selection: YearSelection;
  yearOptions: string[];
  expanded: boolean;
  toggleExpanded: () => void;
}

const NO_YEARS: string[] = [];

export const useTradingPage = (): TradingPageState => {
  const { yearSelection } = useGlobalFilters();
  const today = todayIso();
  const period = useMemo(() => investmentPeriod(yearSelection, today), [yearSelection, today]);
  const { data, isLoading, error } = useTrading(period);
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = useCallback(() => setExpanded((current) => !current), []);
  const yearOptions = data?.anios ?? NO_YEARS;

  return { data, isLoading, error, selection: yearSelection, yearOptions, expanded, toggleExpanded };
};
