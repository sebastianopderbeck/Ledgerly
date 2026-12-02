import { ResponsiveBar, type BarDatum } from "@nivo/bar";
import type { AxisTickProps } from "@nivo/axes";
import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { formatSignedUsdt, formatUsdt } from "../../format.js";
import { splitTickLabel, tradingBarsRange, type TradingBar, type TradingBarKind } from "../../trading.js";
import { nivoTheme } from "./nivoTheme.js";

interface TradingBridgeChartProps {
  bars: TradingBar[];
}

interface BridgeBar {
  id: string | number;
  data: BarDatum;
}

const KEYS = ["base", "positivo", "negativo"];
const TRANSPARENT = "rgba(0,0,0,0)";
const COPY_OPACITY = 0.35;
const Y_TICKS = 5;
const LINE_HEIGHT = 14;
const TICK_OFFSET = 14;

const renderWrappedTick = ({ value, x, y, textAnchor, theme }: AxisTickProps<string>) => {
  const lines = splitTickLabel(String(value));
  const tspans = lines.map((line, lineIndex) => (
    <tspan key={line} x={0} dy={lineIndex === 0 ? 0 : LINE_HEIGHT}>{line}</tspan>
  ));
  const textStyle = { ...theme.text, dominantBaseline: "central" } as const;

  return (
    <g transform={`translate(${x},${y + TICK_OFFSET})`}>
      <text textAnchor={textAnchor === "middle" ? "middle" : "start"} style={textStyle}>{tspans}</text>
    </g>
  );
};

export const TradingBridgeChart = ({ bars }: TradingBridgeChartProps) => {
  const theme = useTheme();
  const { success, error } = theme.palette;
  const rows: BarDatum[] = bars.map(({ paso, valor, base, positivo, negativo, tipo }) => ({ paso, valor, base, positivo, negativo, tipo }));
  const barColors: Record<Exclude<TradingBarKind, "total">, string> = {
    copy: alpha(success.main, COPY_OPACITY),
    suma: success.main,
    resta: error.main,
  };
  const colorOf = ({ id, data }: BridgeBar): string => {
    if (id === "base") return TRANSPARENT;
    if (data.tipo === "total") return Number(data.valor) < 0 ? error.main : success.main;
    return barColors[data.tipo as Exclude<TradingBarKind, "total">];
  };
  const labelOf = ({ id, value, data }: { id: string | number; value: number | null; data: BarDatum }): string => {
    if (id === "base" || !value) return "";
    const showOnNegative = id === "negativo" && Number(data.positivo) === 0;
    if (id === "positivo" || showOnNegative) return formatSignedUsdt(Number(data.valor));
    return "";
  };
  const { min, max } = tradingBarsRange(bars);

  return (
    <Box sx={{ height: 280 }}>
      <ResponsiveBar
        data={rows}
        theme={nivoTheme(theme)}
        keys={KEYS}
        indexBy="paso"
        groupMode="stacked"
        valueScale={{ type: "linear", min, max }}
        colors={colorOf}
        margin={{ top: 24, right: 16, bottom: 64, left: 56 }}
        padding={0.35}
        borderRadius={4}
        enableGridX={false}
        isInteractive={false}
        label={labelOf}
        labelTextColor={theme.palette.text.primary}
        axisBottom={{ tickSize: 0, tickPadding: 8, renderTick: renderWrappedTick }}
        gridYValues={Y_TICKS}
        axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: Y_TICKS, format: (value) => formatUsdt(Number(value)) }}
        motionConfig="gentle"
      />
    </Box>
  );
};
