import LocalTaxiOutlinedIcon from "@mui/icons-material/LocalTaxiOutlined";
import TimelineOutlinedIcon from "@mui/icons-material/TimelineOutlined";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import EventRepeatOutlinedIcon from "@mui/icons-material/EventRepeatOutlined";
import { formatMoney } from "../format.js";
import type { UberKpis } from "../uberMonthView.js";
import { Kpi } from "./Kpi.js";
import { KpiGrid } from "./KpiGrid.js";

interface UberKpiCardsProps {
  kpis: UberKpis;
}

const money = (value: number): string => formatMoney(value, "ARS");

const count = (value: number): string => String(Math.round(value));

const dash = (): string => "—";

export const UberKpiCards = ({
  kpis: { monthLabel, total, totalSub, baselineLabel, baseline, baselineSub, trips, tripsSub, yearTotal, yearSub },
}: UberKpiCardsProps) => {
  const baselineValue = baseline ?? 0;
  const baselineFormat = baseline === null ? dash : money;

  return (
    <KpiGrid cardCount={4}>
      <Kpi label={monthLabel} value={total} format={money} sub={totalSub} icon={<LocalTaxiOutlinedIcon />} color="primary" />
      <Kpi
        label={baselineLabel}
        value={baselineValue}
        format={baselineFormat}
        sub={baselineSub}
        icon={<TimelineOutlinedIcon />}
        color="secondary"
      />
      <Kpi label="Viajes" value={trips} format={count} sub={tripsSub} icon={<ConfirmationNumberOutlinedIcon />} color="warning" />
      <Kpi label="En el año" value={yearTotal} format={money} sub={yearSub} icon={<EventRepeatOutlinedIcon />} color="success" />
    </KpiGrid>
  );
};
