import { Box, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { formatMoney, formatPercent } from "../format.js";
import type { FundingSummary } from "../investments.js";
import { ChartCard } from "./charts/ChartCard.js";

interface InvestmentFundingCardProps {
  summary: FundingSummary;
}

interface FundingRow {
  label: string;
  value: string;
  total?: boolean;
}

interface FundingBarProps {
  invertido: number;
  sinInvertir: number;
}

const SUBTITLE = "Meses completos de Flujo, en pesos.";
const INVESTED_LABEL = "A la cartera";
const IDLE_LABEL = "Quedó en la cuenta o se gastó fuera de lo registrado";
const NOTHING_FREE = "En estos meses no te quedó plata libre.";

const rowSx = (total: boolean): SxProps<Theme> => ({
  display: "flex", justifyContent: "space-between", gap: 2, py: 0.75,
  borderTop: total ? 1 : 0, borderColor: "divider", fontWeight: total ? 700 : 400,
});
const barSx: SxProps<Theme> = { display: "flex", height: 12, borderRadius: 1, overflow: "hidden", bgcolor: "action.hover", mt: 1 };
const legendSx: SxProps<Theme> = { display: "flex", flexWrap: "wrap", columnGap: 2, rowGap: 0.5, mt: 1 };
const swatchSx = (bgcolor: string): SxProps<Theme> => ({ width: 10, height: 10, borderRadius: 0.5, bgcolor, display: "inline-block", mr: 0.75 });

const ars = (value: number): string => formatMoney(value, "ARS");
const minus = (value: number): string => `− ${ars(value)}`;

const FundingBar = ({ invertido, sinInvertir }: FundingBarProps) => (
  <>
    <Box sx={barSx} aria-hidden>
      <Box sx={{ flex: invertido, bgcolor: "primary.main" }} />
      <Box sx={{ flex: sinInvertir, bgcolor: "action.disabled" }} />
    </Box>
    <Box sx={legendSx}>
      <Typography variant="caption" color="text.secondary"><Box component="span" sx={swatchSx("primary.main")} />{INVESTED_LABEL}</Typography>
      <Typography variant="caption" color="text.secondary"><Box component="span" sx={swatchSx("action.disabled")} />{IDLE_LABEL}</Typography>
    </Box>
  </>
);

export const InvestmentFundingCard = ({ summary }: InvestmentFundingCardProps) => {
  const { ingresos, tarjetas, hipoteca, otros, libre, invertido, porcentaje, sinInvertir, excedente, meses, notas } = summary;
  const rows: FundingRow[] = [
    { label: "Ingresos", value: ars(ingresos) },
    { label: "Tarjetas de crédito", value: minus(tarjetas) },
    { label: "Crédito hipotecario", value: minus(hipoteca) },
    { label: "Auto, servicios y suscripciones", value: minus(otros) },
    { label: "Te quedó libre", value: ars(libre), total: true },
  ];
  const rowItems = rows.map(({ label, value, total = false }) => (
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
    : <FundingBar invertido={Math.max(invertido, 0)} sinInvertir={sinInvertir} />;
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
