import { ResponsiveBar } from "@nivo/bar";
import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { formatMoney, formatMoneyCompact, formatMonthLabel } from "../../format.js";
import { formatMonthYear } from "../../isoDate.js";
import { uberTripsLabel } from "../../uberMonthView.js";
import type { UberBar, UberBarTone } from "../../uberTrips.js";
import { ChartCard } from "./ChartCard.js";
import { ChartTooltip } from "./ChartTooltip.js";
import { nivoTheme } from "./nivoTheme.js";
import { useChartLayout } from "./useChartLayout.js";

interface UberMonthlyChartProps {
  bars: UberBar[];
  onSelect: (month: string) => void;
}

type UberBarRow = {
  month: string;
  total: number;
  trips: number;
  tone: UberBarTone;
};

interface UberBarTooltipProps {
  data: UberBarRow;
  color: string;
}

const TONE_OPACITY: Record<UberBarTone, number> = { selected: 1, normal: 0.35, partial: 0.15 };

const monthAbbreviation = (month: string): string => formatMonthYear(month).slice(0, 3).toUpperCase();

const UberBarTooltip = ({ data: { month, total, trips }, color }: UberBarTooltipProps) => (
  <ChartTooltip
    title={formatMonthLabel(month)}
    rows={[{ id: "total", color, value: `${formatMoney(total, "ARS")} · ${uberTripsLabel(trips)}` }]}
  />
);

export const UberMonthlyChart = ({ bars, onSelect }: UberMonthlyChartProps) => {
  const theme = useTheme();
  const { seriesMargin, bottomTicks } = useChartLayout();
  const primary = theme.palette.primary.main;
  const rows: UberBarRow[] = bars.map(({ month, total, trips, tone }) => ({ month, total, trips, tone }));
  const colorOf = (tone: UberBarTone): string => (tone === "selected" ? primary : alpha(primary, TONE_OPACITY[tone]));

  return (
    <ChartCard title="Por mes">
      <Box sx={{ height: 240, "& svg rect": { cursor: "pointer" } }}>
        <ResponsiveBar
          data={rows}
          theme={nivoTheme(theme)}
          keys={["total"]}
          indexBy="month"
          colors={({ data }) => colorOf(data.tone)}
          margin={seriesMargin({ top: 16, right: 24, bottom: 40, left: 64 })}
          padding={0.35}
          borderRadius={6}
          enableLabel={false}
          enableGridX={false}
          axisBottom={{
            tickSize: 0,
            tickPadding: 10,
            tickValues: bottomTicks(rows.map(({ month }) => month)),
            format: (value) => monthAbbreviation(String(value)),
          }}
          axisLeft={{ tickSize: 0, tickPadding: 8, format: (value) => formatMoneyCompact(Number(value), "ARS") }}
          tooltip={UberBarTooltip}
          onClick={({ indexValue }) => onSelect(String(indexValue))}
          motionConfig="gentle"
        />
      </Box>
    </ChartCard>
  );
};
