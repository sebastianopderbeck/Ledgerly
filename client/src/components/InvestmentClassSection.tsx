import { Box, Button, Card, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useTheme } from "@mui/material";
import type {
  Currency, InvestmentAlert, InvestmentBridge, InvestmentClass, InvestmentClassBridge, ManualAssetDTO,
} from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import { CLASS_COLOR_SLOT, alertLabel, amountIn, classLabel, rendimientoLabel, startDateLabel } from "../investments.js";
import { useIsMobile } from "../useIsMobile.js";
import { seriesColor } from "./charts/palette.js";
import { RecordCard, recordListSx, type RecordField } from "./RecordCard.js";

interface InvestmentClassSectionProps {
  clases: InvestmentClassBridge[];
  total: InvestmentBridge;
  assets: ManualAssetDTO[];
  currency: Currency;
  desde: string;
  onEditAsset: (assetId: string) => void;
  onAddValue: (assetId: string) => void;
}

interface SectionRow {
  key: string;
  label: string;
  color: string | null;
  bridge: InvestmentBridge;
  assets: ManualAssetDTO[];
  alertas: InvestmentAlert[];
}

interface AssetButtonsProps {
  row: SectionRow;
  onEditAsset: (assetId: string) => void;
}

interface AlertChipsProps {
  row: SectionRow;
  currency: Currency;
  onAddValue: (assetId: string) => void;
}

interface AmountWithDateProps {
  amount: string;
  date: string;
}

const TOTAL_LABEL = "Total";

const AssetButtons = ({ row, onEditAsset }: AssetButtonsProps) => {
  const buttons = row.assets.map(({ id, nombre }) => (
    <Button key={id} size="small" aria-label={`editar ${nombre}`} onClick={() => onEditAsset(id)} sx={{ minWidth: 0, px: 0.75 }}>
      {nombre}
    </Button>
  ));
  return <Box sx={{ display: "flex", flexWrap: "wrap", ml: -0.75 }}>{buttons}</Box>;
};

const AlertChips = ({ row, currency, onAddValue }: AlertChipsProps) => {
  const varias = row.assets.length > 1;
  const nombreDe = (activoId: string): string | null =>
    (varias ? row.assets.find(({ id }) => id === activoId)?.nombre ?? null : null);
  const chips = row.alertas.map((alerta) => (
    <Chip
      key={`${alerta.activoId}-${alerta.aviso}`}
      size="small"
      color="warning"
      variant="outlined"
      label={alertLabel(alerta, nombreDe(alerta.activoId), currency)}
      onClick={() => onAddValue(alerta.activoId)}
    />
  ));
  return <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>{chips}</Box>;
};

const AmountWithDate = ({ amount, date }: AmountWithDateProps) => (
  <>
    {amount}
    {date && <Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>{date}</Typography>}
  </>
);

const ClassName = ({ row }: Pick<AssetButtonsProps, "row">) => (
  <Box sx={{ display: "flex", alignItems: "center", gap: 1, fontWeight: 600 }}>
    {row.color && <Box component="span" sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: row.color }} />}
    {row.label}
  </Box>
);

export const InvestmentClassSection = ({
  clases, total, assets, currency, desde, onEditAsset, onAddValue,
}: InvestmentClassSectionProps) => {
  const theme = useTheme();
  const isMobile = useIsMobile();
  const money = (value: number): string => formatMoney(value, currency);
  const result = ({ ganancia, rendimiento }: InvestmentBridge): string =>
    `${money(amountIn(ganancia, currency))} · ${rendimientoLabel(currency === "USD" ? rendimiento.usd : rendimiento.ars)}`;
  const colorOf = (clase: InvestmentClass | null): string =>
    (clase === null ? theme.palette.text.secondary : seriesColor(theme.palette.mode, CLASS_COLOR_SLOT[clase]));
  const inicioOf = (bridge: InvestmentBridge) => (
    <AmountWithDate amount={money(amountIn(bridge.inicio, currency))} date={startDateLabel(bridge.inicioFecha, desde)} />
  );

  const classRows: SectionRow[] = clases.map((bridge) => ({
    key: bridge.clase ?? "otras",
    label: classLabel(bridge.clase),
    color: colorOf(bridge.clase),
    bridge,
    assets: assets.filter(({ id }) => bridge.activoIds.includes(id)),
    alertas: bridge.alertas,
  }));
  const totalRow: SectionRow = { key: "total", label: TOTAL_LABEL, color: null, bridge: total, assets: [], alertas: [] };
  const rows = [...classRows, totalRow];

  if (isMobile) {
    const cards = rows.map((row) => {
      const highlights: RecordField[] = [
        { label: "Hoy", value: money(amountIn(row.bridge.hoy, currency)) },
        { label: "Rendimiento", value: result(row.bridge) },
      ];
      const details: RecordField[] = [
        { label: "Inicio", value: inicioOf(row.bridge) },
        { label: "Pusiste", value: money(amountIn(row.bridge.aporteNeto, currency)) },
        ...(row.assets.length > 0 ? [{ label: "Inversiones", value: <AssetButtons row={row} onEditAsset={onEditAsset} /> }] : []),
      ];
      return (
        <RecordCard
          key={row.key}
          title={row.label}
          badge={<AlertChips row={row} currency={currency} onAddValue={onAddValue} />}
          highlights={highlights}
          details={details}
        />
      );
    });
    return <Box sx={recordListSx}>{cards}</Box>;
  }

  const tableRows = rows.map((row) => (
    <TableRow key={row.key} sx={row.key === "total" ? { "& td": { fontWeight: 700, borderBottom: 0 } } : undefined}>
      <TableCell>
        <ClassName row={row} />
        {row.assets.length > 0 && <AssetButtons row={row} onEditAsset={onEditAsset} />}
        <AlertChips row={row} currency={currency} onAddValue={onAddValue} />
      </TableCell>
      <TableCell align="right">{inicioOf(row.bridge)}</TableCell>
      <TableCell align="right">{money(amountIn(row.bridge.aporteNeto, currency))}</TableCell>
      <TableCell align="right">{money(amountIn(row.bridge.hoy, currency))}</TableCell>
      <TableCell align="right">{result(row.bridge)}</TableCell>
    </TableRow>
  ));

  return (
    <Card>
      <Box sx={{ p: 2, pb: 0 }}>
        <Typography variant="h6">Por tipo de activo</Typography>
      </Box>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Tipo</TableCell>
              <TableCell align="right">Inicio</TableCell>
              <TableCell align="right">Pusiste</TableCell>
              <TableCell align="right">Hoy</TableCell>
              <TableCell align="right">Rendimiento</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{tableRows}</TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
};
