import { Alert } from "@mui/material";
import type { TradingDTO } from "@ledgerly/shared";
import { tradingInsight } from "../trading.js";

interface TradingInsightProps {
  data: TradingDTO;
}

export const TradingInsight = ({ data }: TradingInsightProps) => {
  const message = tradingInsight(data);
  if (!message) return null;

  return <Alert severity="warning" sx={{ mb: 3 }}>{message}</Alert>;
};
