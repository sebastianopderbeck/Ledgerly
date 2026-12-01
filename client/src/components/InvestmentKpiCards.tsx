import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import type { Currency, InvestmentBridge, Money } from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import { amountIn, gainColor, gainSubtitle, otherCurrency } from "../investments.js";
import { Kpi } from "./Kpi.js";
import { KpiGrid } from "./KpiGrid.js";

interface InvestmentKpiCardsProps {
  total: InvestmentBridge;
  currency: Currency;
  inflacion: number | null;
}

export const InvestmentKpiCards = ({ total, currency, inflacion }: InvestmentKpiCardsProps) => {
  const other = otherCurrency(currency);
  const format = (value: number): string => formatMoney(value, currency);
  const approx = (money: Money): string => `≈ ${formatMoney(amountIn(money, other), other)}`;
  const sinValuar = amountIn(total.sinValuar, currency);
  const ganancia = amountIn(total.ganancia, currency);
  const pusisteSub = sinValuar !== 0 ? `+ ${format(sinValuar)} todavía sin valuar` : approx(total.aporteNeto);

  return (
    <KpiGrid cardCount={4}>
      <Kpi label="Empezaste con" value={amountIn(total.inicio, currency)} format={format} sub={approx(total.inicio)} icon={<FlagOutlinedIcon />} color="secondary" />
      <Kpi label="Pusiste en el período" value={amountIn(total.aporteNeto, currency)} format={format} sub={pusisteSub} icon={<AddCircleOutlineIcon />} color="primary" />
      <Kpi label="Ganó el mercado" value={ganancia} format={format} sub={gainSubtitle(total.rendimiento, currency, inflacion)} icon={<TrendingUpIcon />} color={gainColor(ganancia)} />
      <Kpi label="Tenés hoy" value={amountIn(total.hoy, currency)} format={format} sub={approx(total.hoy)} icon={<AccountBalanceWalletIcon />} color="primary" />
    </KpiGrid>
  );
};
