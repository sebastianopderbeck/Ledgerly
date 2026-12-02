import { Link as RouterLink } from "react-router-dom";
import { Alert, Button, CircularProgress, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { ChartCard } from "../components/charts/ChartCard.js";
import { TradingBridgeChart } from "../components/charts/TradingBridgeChart.js";
import { FiltersBar, type FilterField } from "../components/FiltersBar.js";
import { MotionBox } from "../components/motion/motion.js";
import { staggerContainer } from "../components/motion/variants.js";
import { tapTargetSx } from "../components/tapTarget.js";
import { TradingByCoin } from "../components/TradingByCoin.js";
import { TradingInsight } from "../components/TradingInsight.js";
import { TradingKpiCards } from "../components/TradingKpiCards.js";
import { TradingTradesList } from "../components/TradingTradesList.js";
import { TradingVerdictCard } from "../components/TradingVerdictCard.js";
import {
  BRIDGE_CHART_TITLE, TRADING_EMPTY_TEXT, TRADING_FOOTNOTE, TRADING_INTRO, tradingBars, tradingNoRowsText, unknownRowsNote,
} from "../trading.js";
import { useTradingPage } from "./useTradingPage.js";

const FIELDS: FilterField[] = ["year"];

const chartSx: SxProps<Theme> = { mb: 3 };

export const TradingPage = () => {
  const { data, isLoading, error, selection, yearOptions, expanded, toggleExpanded } = useTradingPage();
  const intro = <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>{TRADING_INTRO}</Typography>;
  const filters = <FiltersBar fields={FIELDS} yearOptions={yearOptions} />;

  if (isLoading) return <CircularProgress />;
  if (error) {
    return (
      <>
        {intro}
        {filters}
        <Alert severity="error">{error.message}</Alert>
      </>
    );
  }
  if (!data) {
    return (
      <>
        {intro}
        <Typography color="text.secondary">{TRADING_EMPTY_TEXT}</Typography>
        <Button component={RouterLink} to="/import" variant="outlined" sx={{ mt: 2, ...tapTargetSx }}>Importar</Button>
      </>
    );
  }
  if (data.movimientos === 0) {
    return (
      <>
        {intro}
        {filters}
        <Typography color="text.secondary">{tradingNoRowsText(selection)}</Typography>
      </>
    );
  }

  const unknownNote = data.avisos.desconocidos > 0 ? ` ${unknownRowsNote(data.avisos.desconocidos)}` : "";

  return (
    <>
      {intro}
      {filters}
      <TradingVerdictCard data={data} selection={selection} />
      <TradingKpiCards data={data} />
      <MotionBox variants={staggerContainer} initial="hidden" animate="visible" sx={chartSx}>
        <ChartCard title={BRIDGE_CHART_TITLE}>
          <TradingBridgeChart bars={tradingBars(data)} />
        </ChartCard>
      </MotionBox>
      <TradingInsight data={data} />
      <TradingByCoin coins={data.porMoneda} />
      <TradingTradesList trades={data.trades.lista} expanded={expanded} onToggleExpanded={toggleExpanded} />
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
        {`${TRADING_FOOTNOTE}${unknownNote}`}
      </Typography>
    </>
  );
};
