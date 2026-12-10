import { Box, Card, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { formatMoney } from "../format.js";
import type { UberStatementGroup, UberTripRow } from "../uberMonthView.js";

interface UberTripsListProps {
  title: string;
  count: string;
  groups: UberStatementGroup[];
  emptyMessage: string | null;
}

interface UberGroupProps {
  group: UberStatementGroup;
}

interface UberRowProps {
  row: UberTripRow;
}

const lineSx: SxProps<Theme> = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 2,
  px: 2,
  py: 1.25,
  borderBottom: 1,
  borderColor: "divider",
};

const groupHeaderSx: SxProps<Theme> = { ...lineSx, py: 1, bgcolor: "action.hover" };

const amountSx: SxProps<Theme> = { fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

const money = (value: number): string => formatMoney(value, "ARS");

const UberRow = ({ row: { dayLabel, description, amount } }: UberRowProps) => (
  <Box sx={lineSx}>
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2">{dayLabel}</Typography>
      <Typography variant="caption" color="text.secondary" noWrap component="p">{description}</Typography>
    </Box>
    <Typography variant="body2" sx={amountSx}>{money(amount)}</Typography>
  </Box>
);

const UberGroup = ({ group: { title, subtotal, rows } }: UberGroupProps) => (
  <Box component="section" aria-label={title}>
    <Box sx={groupHeaderSx}>
      <Typography variant="caption" color="text.secondary">{title}</Typography>
      <Typography variant="caption" color="text.secondary" sx={amountSx}>{money(subtotal)}</Typography>
    </Box>
    {rows.map((row) => <UberRow key={row.id} row={row} />)}
  </Box>
);

export const UberTripsList = ({ title, count, groups, emptyMessage }: UberTripsListProps) => {
  const emptyLine = emptyMessage === null
    ? null
    : <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 2 }}>{emptyMessage}</Typography>;

  return (
    <Card sx={{ mt: 3, overflow: "hidden" }}>
      <Box sx={lineSx}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{title}</Typography>
        <Typography variant="body2" color="text.secondary">{count}</Typography>
      </Box>
      {groups.map((group) => <UberGroup key={group.key} group={group} />)}
      {emptyLine}
    </Card>
  );
};
