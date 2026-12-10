import { useCallback, useMemo, useState } from "react";
import type { StatementDTO, TransactionDTO } from "@ledgerly/shared";
import { useStatements, useTransactions } from "../api/hooks.js";
import { uberMonthView, type UberMonthView } from "../uberMonthView.js";
import {
  UBER_TRANSACTIONS_QUERY, uberBarWindow, uberCompleteRange, uberMonths, uberMovements, uberSelectedMonth, type UberBar,
} from "../uberTrips.js";

export interface UberPageState {
  isLoading: boolean;
  isError: boolean;
  monthKeys: string[];
  monthView: UberMonthView | null;
  bars: UberBar[];
  selectMonth: (month: string) => void;
}

const NO_TRANSACTIONS: TransactionDTO[] = [];
const NO_STATEMENTS: StatementDTO[] = [];

export const useUberPage = (): UberPageState => {
  const transactionsQuery = useTransactions(UBER_TRANSACTIONS_QUERY);
  const statementsQuery = useStatements();
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [barAnchor, setBarAnchor] = useState<string | null>(null);
  const transactions = transactionsQuery.data?.items ?? NO_TRANSACTIONS;
  const statements = statementsQuery.data ?? NO_STATEMENTS;

  const movements = useMemo(() => uberMovements(transactions), [transactions]);
  const months = useMemo(() => uberMonths(movements, uberCompleteRange(movements, statements)), [movements, statements]);
  const selected = uberSelectedMonth(months, chosenMonth);

  const monthView = useMemo(
    () => (selected === null ? null : uberMonthView({ months, movements, statements, selected })),
    [months, movements, statements, selected],
  );
  const bars = useMemo(() => (selected === null ? [] : uberBarWindow(months, selected, barAnchor)), [months, selected, barAnchor]);
  const monthKeys = useMemo(() => months.map(({ month }) => month), [months]);
  const selectMonth = useCallback((month: string) => {
    setChosenMonth(month);
    setBarAnchor(uberBarWindow(months, month, barAnchor).at(-1)?.month ?? null);
  }, [months, barAnchor]);

  return {
    isLoading: transactionsQuery.isLoading || statementsQuery.isLoading,
    isError: transactionsQuery.isError || statementsQuery.isError,
    monthKeys,
    monthView,
    bars,
    selectMonth,
  };
};
