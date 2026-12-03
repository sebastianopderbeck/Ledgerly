import { ResponsiveLine } from "@nivo/line";
import { linearGradientDef } from "@nivo/core";
import { Box, Typography, useTheme } from "@mui/material";
import { usePaidMonthly, type StatFilters } from "../../api/hooks.js";
import { formatMoney, formatMoneyCompact } from "../../format.js";
import { seriesColor } from "./palette.js";
import { nivoTheme } from "./nivoTheme.js";
import { useChartLayout } from "./useChartLayout.js";
import { mobileLineTouch } from "./ChartTooltip.js";

const CAPTION = "Lo que pagaste de las tarjetas, según el mes en que vence cada resumen.";

export const MonthlyTrendChart = (filters: StatFilters) => {
  const theme = useTheme();
  const { isMobile, seriesMargin, bottomTicks } = useChartLayout();
  const { data } = usePaidMonthly(filters);
  if (!data || data.length === 0) return <Typography color="text.secondary">Sin datos</Typography>;

  const color = seriesColor(theme.palette.mode, 0);
  const series = [{ id: "Pagado", data: data.map((d) => ({ x: d.month, y: d.total })) }];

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
          defs={[linearGradientDef("monthlyArea", [
            { offset: 0, color: "inherit", opacity: 0.35 },
            { offset: 100, color: "inherit", opacity: 0 },
          ])]}
          fill={[{ match: "*", id: "monthlyArea" }]}
          enableGridX={false}
          axisBottom={{ tickSize: 0, tickPadding: 10, ...(isMobile ? { tickRotation: -45 } : {}), tickValues: bottomTicks(data.map((d) => d.month)) }}
          axisLeft={{ tickSize: 0, tickPadding: 8, format: (value) => formatMoneyCompact(Number(value), filters.currency) }}
          yFormat={(value) => formatMoney(Number(value), filters.currency)}
          useMesh
          {...(isMobile ? mobileLineTouch : {})}
          motionConfig="gentle"
        />
      </Box>
    </>
  );
};
