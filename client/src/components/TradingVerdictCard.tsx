import { Card, CardContent, Typography } from "@mui/material";
import type { TradingDTO } from "@ledgerly/shared";
import type { YearSelection } from "../filters/globalFilters.js";
import { tradingSubtitle, tradingVerdict, type TradingVerdict } from "../trading.js";
import { compactCardContentSx } from "./compactCardContentSx.js";

interface TradingVerdictCardProps {
  data: TradingDTO;
  selection: YearSelection;
}

const TONE_COLORS: Record<TradingVerdict["tono"], string> = {
  success: "success.main",
  error: "error.main",
  neutral: "text.primary",
};

export const TradingVerdictCard = ({ data, selection }: TradingVerdictCardProps) => {
  const { texto, monto, tono } = tradingVerdict(selection, data.resultado);
  const color = TONE_COLORS[tono];
  const amount = monto ? <Typography variant="h4" component="p" sx={{ color, fontWeight: 700 }}>{monto}</Typography> : null;

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent sx={compactCardContentSx}>
        <Typography variant="h6" component="p">{texto}</Typography>
        {amount}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tradingSubtitle(data)}</Typography>
      </CardContent>
    </Card>
  );
};
