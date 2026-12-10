import { CircularProgress, Typography } from "@mui/material";
import { BudgetMonthPicker } from "../components/BudgetMonthPicker.js";
import { UberKpiCards } from "../components/UberKpiCards.js";
import { UberTripsList } from "../components/UberTripsList.js";
import { UberMonthlyChart } from "../components/charts/UberMonthlyChart.js";
import { useUberPage } from "./useUberPage.js";

const INTRO = "Cuánto gastás en Uber, Didi y Cabify por mes y en qué resumen se cobra cada viaje.";
const ERROR = "No pudimos cargar los viajes.";
const EMPTY = "Todavía no hay viajes de Uber, Didi ni Cabify en los resúmenes importados.";

const Intro = () => <Typography color="text.secondary" sx={{ mb: 3 }}>{INTRO}</Typography>;

export const UberPage = () => {
  const { isLoading, isError, monthKeys, monthView, bars, selectMonth } = useUberPage();

  if (isLoading) {
    return (
      <>
        <Intro />
        <CircularProgress />
      </>
    );
  }

  if (isError) {
    return (
      <>
        <Intro />
        <Typography color="error">{ERROR}</Typography>
      </>
    );
  }

  if (monthView === null) {
    return (
      <>
        <Intro />
        <Typography color="text.secondary">{EMPTY}</Typography>
      </>
    );
  }

  const { month, partial, kpis, listTitle, listCount, groups, emptyMessage } = monthView;

  return (
    <>
      <Intro />
      <BudgetMonthPicker month={month} months={monthKeys} partial={partial} onChange={selectMonth} />
      <UberKpiCards kpis={kpis} />
      <UberMonthlyChart bars={bars} onSelect={selectMonth} />
      <UberTripsList title={listTitle} count={listCount} groups={groups} emptyMessage={emptyMessage} />
    </>
  );
};
