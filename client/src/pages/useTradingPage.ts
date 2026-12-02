import { useCallback, useMemo, useState } from "react";
import type { TradingDTO } from "@ledgerly/shared";
import { useTrading } from "../api/hooks.js";
import { useGlobalFilters } from "../filters/useGlobalFilters.js";
import type { YearSelection } from "../filters/globalFilters.js";
import { investmentPeriod } from "../investments.js";
import { todayIso } from "../isoDate.js";
import { tradingBars, tradingBarsDomain, tradingFootnote, type TradingBar, type TradingBarsRange } from "../trading.js";

export interface TradingPageState {
  data: TradingDTO | null | undefined;
  isLoading: boolean;
  error: Error | null;
  selection: YearSelection;
  yearOptions: string[];
  bars: TradingBar[];
  domain: TradingBarsRange;
  footnote: string;
  expanded: boolean;
  toggleExpanded: () => void;
}

const NO_YEARS: string[] = [];
const NO_BARS: TradingBar[] = [];
const EMPTY_DOMAIN: TradingBarsRange = { min: 0, max: 0 };

export const useTradingPage = (): TradingPageState => {
  const { yearSelection } = useGlobalFilters();
  const today = todayIso();
  const period = useMemo(() => investmentPeriod(yearSelection, today), [yearSelection, today]);
  const { data, isLoading, error } = useTrading(period);
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = useCallback(() => setExpanded((current) => !current), []);
  const yearOptions = data?.anios ?? NO_YEARS;
  const bars = useMemo(() => (data ? tradingBars(data) : NO_BARS), [data]);
  const domain = useMemo(() => (data ? tradingBarsDomain(bars) : EMPTY_DOMAIN), [data, bars]);
  const footnote = useMemo(() => (data ? tradingFootnote(data) : ""), [data]);

  return { data, isLoading, error, selection: yearSelection, yearOptions, bars, domain, footnote, expanded, toggleExpanded };
};
