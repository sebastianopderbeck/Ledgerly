import { ResponsiveBar, type BarCustomLayerProps, type BarDatum } from "@nivo/bar";
import type { AxisTickProps } from "@nivo/axes";
import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { formatUsdt } from "../../format.js";
import { splitTickLabel, tradingBarLabel, tradingBarsDomain, type TradingBar, type TradingBarKind } from "../../trading.js";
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
const LABEL_GAP = 6;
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
  const { min, max } = tradingBarsDomain(bars);
  const barsByStep = new Map(bars.map((bar) => [bar.paso, bar]));
  const ValueLabels = ({ bars: segments, yScale }: BarCustomLayerProps<BarDatum>) => {
    const firstSegments = new Map(segments.map((segment) => [String(segment.data.indexValue), segment]));
    const labels = [...firstSegments].flatMap(([paso, { x, width }]) => {
      const bar = barsByStep.get(paso);
      if (!bar) return [];
      const { texto, valor, lado } = tradingBarLabel(bar);
      const above = lado === "arriba";
      const y = Number(yScale(valor)) + (above ? -LABEL_GAP : LABEL_GAP);
      return [
        <text
          key={paso}
          x={x + width / 2}
          y={y}
          textAnchor="middle"
          dominantBaseline={above ? "auto" : "hanging"}
          fill={theme.palette.text.primary}
          fontSize={12}
          fontWeight={600}
        >
          {texto}
        </text>,
      ];
    });
    return <g>{labels}</g>;
  };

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
        enableLabel={false}
        layers={["grid", "axes", "bars", "markers", ValueLabels]}
        axisBottom={{ tickSize: 0, tickPadding: 8, renderTick: renderWrappedTick }}
        gridYValues={Y_TICKS}
        axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: Y_TICKS, format: (value) => formatUsdt(Number(value)) }}
        motionConfig="gentle"
      />
    </Box>
  );
};
