import { ResponsiveBar, type BarDatum } from "@nivo/bar";
import { Box, useTheme } from "@mui/material";
import type { Currency } from "@ledgerly/shared";
import { formatMoneyCompact } from "../../format.js";
import { bridgeStepLabel, type BridgeStep, type BridgeStepName } from "../../investments.js";
import { useIsMobile } from "../../useIsMobile.js";
import { nivoTheme } from "./nivoTheme.js";

interface InvestmentBridgeChartProps {
  steps: BridgeStep[];
  currency: Currency;
}

interface BridgeBar {
  id: string | number;
  data: BarDatum;
}

const KEYS = ["base", "valor"];
const TRANSPARENT = "rgba(0,0,0,0)";
const Y_TICKS = 5;

export const InvestmentBridgeChart = ({ steps, currency }: InvestmentBridgeChartProps) => {
  const theme = useTheme();
  const isMobile = useIsMobile();
  const rows: BarDatum[] = steps.map(({ paso, base, valor, negativo }) => ({ paso, base, valor, negativo: negativo ? 1 : 0 }));
  const stepColors: Record<BridgeStepName, string> = {
    Inicio: theme.palette.secondary.main,
    Aportes: theme.palette.primary.main,
    Rendimiento: theme.palette.success.main,
    Hoy: theme.palette.text.primary,
  };
  const colorOf = ({ id, data }: BridgeBar): string => {
    if (id === "base") return TRANSPARENT;
    if (data.negativo === 1) return theme.palette.error.main;
    return stepColors[String(data.paso) as BridgeStepName];
  };

  return (
    <Box sx={{ height: 260 }}>
      <ResponsiveBar
        data={rows}
        theme={nivoTheme(theme)}
        keys={KEYS}
        indexBy="paso"
        groupMode="stacked"
        colors={colorOf}
        margin={{ top: 24, right: 16, bottom: 32, left: 64 }}
        padding={0.35}
        borderRadius={4}
        enableGridX={false}
        isInteractive={false}
        label={({ id, value }) => (id === "valor" && value ? formatMoneyCompact(value, currency) : "")}
        labelTextColor={theme.palette.background.paper}
        axisBottom={{ tickSize: 0, tickPadding: 8, format: (value) => bridgeStepLabel(String(value) as BridgeStepName, isMobile) }}
        gridYValues={Y_TICKS}
        axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: Y_TICKS, format: (value) => formatMoneyCompact(Number(value), currency) }}
        motionConfig="gentle"
      />
    </Box>
  );
};
