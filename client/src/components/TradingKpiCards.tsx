import type { ReactElement } from "react";
import CandlestickChartOutlinedIcon from "@mui/icons-material/CandlestickChartOutlined";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import type { TradingDTO } from "@ledgerly/shared";
import { tradingKpis, type TradingKpiKey } from "../trading.js";
import { Kpi } from "./Kpi.js";
import { KpiGrid } from "./KpiGrid.js";

interface TradingKpiCardsProps {
  data: TradingDTO;
}

const ICONS: Record<TradingKpiKey, ReactElement> = {
  trades: <CandlestickChartOutlinedIcon />,
  ganados: <EmojiEventsOutlinedIcon />,
  ganancia: <TrendingUpIcon />,
  perdida: <TrendingDownIcon />,
};

export const TradingKpiCards = ({ data }: TradingKpiCardsProps) => {
  const cards = tradingKpis(data).map(({ key, label, value, format, sub, color }) => (
    <Kpi key={key} label={label} value={value} format={format} sub={sub} icon={ICONS[key]} color={color} />
  ));

  return <KpiGrid cardCount={4}>{cards}</KpiGrid>;
};
