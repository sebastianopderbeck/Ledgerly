import { ResponsiveLine } from "@nivo/line";
import { linearGradientDef } from "@nivo/core";
import { Box, Typography, useTheme } from "@mui/material";
import { useMonthlyUsd, type StatFilters } from "../../api/hooks.js";
import { formatMoney, formatMoneyCompact } from "../../format.js";
import { seriesColor } from "./palette.js";
import { nivoTheme } from "./nivoTheme.js";
import { useChartLayout } from "./useChartLayout.js";
import { mobileLineTouch } from "./ChartTooltip.js";

const CAPTION = "Los mismos meses que la evolución mensual: los pesos al oficial del mes más lo que pagaste en dólares.";

export const MonthlyUsdChart = (filters: StatFilters) => {
  const theme = useTheme();
  const { isMobile, seriesMargin, bottomTicks } = useChartLayout();
  const { data } = useMonthlyUsd(filters);
  const points = (data ?? []).filter((d) => d.totalUsd != null);
  if (points.length === 0) return <Typography color="text.secondary">Sin datos</Typography>;

  const color = seriesColor(theme.palette.mode, 2);
  const series = [{ id: "USD", data: points.map((d) => ({ x: d.month, y: d.totalUsd as number })) }];

  return (
    <>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>{CAPTION}</Typography>
      <Box sx={{ height: 260 }}>
        <ResponsiveLine
          data={series}
          theme={nivoTheme(theme)}
          colors={[color]}
          margin={seriesMargin({ top: 16, right: 24, bottom: isMobile ? 64 : 40, left: 64 })}
          xScale={{ type: "point" }}
          yScale={{ type: "linear", min: 0, max: "auto" }}
          curve="monotoneX"
          lineWidth={3}
          pointSize={8}
          pointColor={theme.palette.background.paper}
          pointBorderWidth={2}
          pointBorderColor={{ from: "serieColor" }}
          enableArea
          areaOpacity={1}
          defs={[linearGradientDef("usdArea", [
            { offset: 0, color: "inherit", opacity: 0.35 },
            { offset: 100, color: "inherit", opacity: 0 },
          ])]}
          fill={[{ match: "*", id: "usdArea" }]}
          enableGridX={false}
          axisBottom={{ tickSize: 0, tickPadding: 10, ...(isMobile ? { tickRotation: -45 } : {}), tickValues: bottomTicks(points.map((d) => d.month)) }}
          axisLeft={{ tickSize: 0, tickPadding: 8, format: (value) => formatMoneyCompact(Number(value), "USD") }}
          yFormat={(value) => formatMoney(Number(value), "USD")}
          useMesh
          {...(isMobile ? mobileLineTouch : {})}
          motionConfig="gentle"
        />
      </Box>
    </>
  );
};
