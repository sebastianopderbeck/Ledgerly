import { useCallback, useMemo } from "react";
import { ResponsiveBar, type BarCustomLayerProps, type BarDatum, type BarLayer } from "@nivo/bar";
import type { AxisTickProps } from "@nivo/axes";
import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { formatUsdt } from "../../format.js";
import {
  splitTickLabel, tradingBarLabel, tradingShortStepLabel,
  type TradingBar, type TradingBarLabel, type TradingBarKind, type TradingBarsRange,
} from "../../trading.js";
import { useIsMobile } from "../../useIsMobile.js";
import { nivoTheme } from "./nivoTheme.js";

interface TradingBridgeChartProps {
  bars: TradingBar[];
  domain: TradingBarsRange;
}

interface BridgeBar {
  id: string | number;
  data: BarDatum;
}

interface ValueLabelsProps extends BarCustomLayerProps<BarDatum> {
  labels: Map<string, TradingBarLabel>;
  color: string;
  fontSize: number;
}

const KEYS = ["base", "positivo", "negativo"];
const TRANSPARENT = "rgba(0,0,0,0)";
const COPY_OPACITY = 0.35;
const Y_TICKS = 5;
const LINE_HEIGHT = 14;
const LABEL_GAP = 6;
const TICK_OFFSET = 14;
const MOBILE_TICK_ROTATION = -45;
const DESKTOP_FONT_SIZE = 12;
const MOBILE_FONT_SIZE = 11;
const CHART_MARGIN = { top: 24, right: 16, bottom: 64, left: 56 };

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

const renderRotatedTick = ({ value, x, y, theme }: AxisTickProps<string>) => {
  const textStyle = { ...theme.text, dominantBaseline: "central" } as const;

  return (
    <g transform={`translate(${x},${y + TICK_OFFSET})`}>
      <text transform={`rotate(${MOBILE_TICK_ROTATION})`} textAnchor="end" style={textStyle}>
        {tradingShortStepLabel(String(value))}
      </text>
    </g>
  );
};

const ValueLabels = ({ bars, yScale, labels, color, fontSize }: ValueLabelsProps) => {
  const firstSegments = new Map(bars.map((segment) => [String(segment.data.indexValue), segment]));
  const texts = [...firstSegments].flatMap(([paso, { x, width }]) => {
    const label = labels.get(paso);
    if (!label) return [];
    const above = label.lado === "arriba";
    const y = Number(yScale(label.valor)) + (above ? -LABEL_GAP : LABEL_GAP);
    return [
      <text
        key={paso}
        x={x + width / 2}
        y={y}
        textAnchor="middle"
        dominantBaseline={above ? "auto" : "hanging"}
        fill={color}
        fontSize={fontSize}
        fontWeight={600}
      >
        {label.texto}
      </text>,
    ];
  });
  return <g>{texts}</g>;
};

export const TradingBridgeChart = ({ bars, domain }: TradingBridgeChartProps) => {
  const theme = useTheme();
  const isMobile = useIsMobile();
  const { success, error } = theme.palette;
  const textColor = theme.palette.text.primary;
  const fontSize = isMobile ? MOBILE_FONT_SIZE : DESKTOP_FONT_SIZE;

  const rows = useMemo<BarDatum[]>(
    () => bars.map(({ paso, valor, base, positivo, negativo, tipo }) => ({ paso, valor, base, positivo, negativo, tipo })),
    [bars],
  );
  const colorOf = useCallback(({ id, data }: BridgeBar): string => {
    if (id === "base") return TRANSPARENT;
    const kind = data.tipo as TradingBarKind;
    const negative = Number(data.valor) < 0;
    if (kind === "copy") return alpha(negative ? error.main : success.main, COPY_OPACITY);
    if (kind === "total") return negative ? error.main : success.main;
    return kind === "suma" ? success.main : error.main;
  }, [success.main, error.main]);
  const labels = useMemo(
    () => new Map(bars.map((bar) => [bar.paso, tradingBarLabel(bar, isMobile)])),
    [bars, isMobile],
  );
  const layers = useMemo<BarLayer<BarDatum>[]>(
    () => [
      "grid", "axes", "bars", "markers",
      (props: BarCustomLayerProps<BarDatum>) => <ValueLabels {...props} labels={labels} color={textColor} fontSize={fontSize} />,
    ],
    [labels, textColor, fontSize],
  );
  const axisBottom = useMemo(
    () => ({ tickSize: 0, tickPadding: 8, renderTick: isMobile ? renderRotatedTick : renderWrappedTick }),
    [isMobile],
  );

  return (
    <Box sx={{ height: 280 }}>
      <ResponsiveBar
        data={rows}
        theme={nivoTheme(theme)}
        keys={KEYS}
        indexBy="paso"
        groupMode="stacked"
        valueScale={{ type: "linear", min: domain.min, max: domain.max }}
        colors={colorOf}
        margin={CHART_MARGIN}
        padding={0.35}
        borderRadius={4}
        enableGridX={false}
        isInteractive={false}
        enableLabel={false}
        layers={layers}
        axisBottom={axisBottom}
        gridYValues={Y_TICKS}
        axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: Y_TICKS, format: (value) => formatUsdt(Number(value)) }}
        motionConfig="gentle"
      />
    </Box>
  );
};
