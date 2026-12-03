import { Box, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { formatMoney, formatPercent } from "../format.js";
import { fundingBarSegments, fundingRows, type FundingSegment, type FundingSummary } from "../investments.js";
import { ChartCard } from "./charts/ChartCard.js";

interface InvestmentFundingCardProps {
  summary: FundingSummary;
}

interface FundingBarProps {
  segments: FundingSegment[];
}

const SUBTITLE = "Meses completos de Flujo, en pesos.";
const NOTHING_FREE = "En estos meses no te quedó plata libre.";

const rowSx = (total: boolean): SxProps<Theme> => ({
  display: "flex", justifyContent: "space-between", gap: 2, py: 0.75,
  borderTop: total ? 1 : 0, borderColor: "divider", fontWeight: total ? 700 : 400,
});
const barSx: SxProps<Theme> = { display: "flex", height: 12, borderRadius: 1, overflow: "hidden", bgcolor: "action.hover", mt: 1 };
const legendSx: SxProps<Theme> = { display: "flex", flexWrap: "wrap", columnGap: 2, rowGap: 0.5, mt: 1 };
const swatchSx = (bgcolor: string): SxProps<Theme> => ({ width: 10, height: 10, borderRadius: 0.5, bgcolor, display: "inline-block", mr: 0.75 });

const ars = (value: number): string => formatMoney(value, "ARS");

const FundingBar = ({ segments }: FundingBarProps) => {
  const bars = segments.map(({ id, valor, color }) => <Box key={id} sx={{ flex: valor, bgcolor: color }} />);
  const legend = segments.map(({ id, label, color }) => (
    <Typography key={id} variant="caption" color="text.secondary"><Box component="span" sx={swatchSx(color)} />{label}</Typography>
  ));
  return (
    <>
      <Box sx={barSx} aria-hidden>{bars}</Box>
      <Box sx={legendSx}>{legend}</Box>
    </>
  );
};

export const InvestmentFundingCard = ({ summary }: InvestmentFundingCardProps) => {
  const { libre, porcentaje, excedente, meses, notas } = summary;
  const rowItems = fundingRows(summary).map(({ label, value, total }) => (
    <Box key={label} sx={rowSx(total)}>
      <Typography component="span" sx={{ fontWeight: "inherit" }}>{label}</Typography>
      <Typography component="span" sx={{ fontWeight: "inherit", flexShrink: 0 }} noWrap>{value}</Typography>
    </Box>
  ));
  const noteItems = notas.map((nota) => (
    <Typography key={nota} variant="caption" color="text.secondary" sx={{ display: "block" }}>{nota}</Typography>
  ));
  const percentLine = porcentaje !== null && (
    <Typography variant="body2" sx={{ mt: 1.5 }}>Invertiste {formatPercent(porcentaje * 100)} de lo que te quedó libre</Typography>
  );
  const usageText = excedente > 0
    ? `Pusiste ${ars(excedente)} más de lo que te quedó libre: salió de ahorros o de antes del período`
    : NOTHING_FREE;
  const usage = excedente > 0 || libre <= 0
    ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{usageText}</Typography>
    : <FundingBar segments={fundingBarSegments(summary)} />;
  const body = meses > 0 && (
    <>
      {rowItems}
      {percentLine}
      {usage}
    </>
  );

  return (
    <ChartCard title="De dónde salió la plata para invertir">
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>{SUBTITLE}</Typography>
      {body}
      <Box sx={{ mt: 1.5 }}>{noteItems}</Box>
    </ChartCard>
  );
};
