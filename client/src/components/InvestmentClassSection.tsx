import { Box, Button, Card, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useTheme } from "@mui/material";
import { isInstrumentAsset } from "@ledgerly/shared";
import type {
  Currency, InvestmentAlert, InvestmentBridge, InvestmentClass, InvestmentClassBridge, ManualAssetDTO,
} from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import { BOND_PAYMENTS_NOTE, alertAction, holdingLabel, showsBondPaymentsNote } from "../instruments.js";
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
  today: string;
  onEditAsset: (assetId: string) => void;
  onAddValue: (assetId: string) => void;
}

interface SectionRow {
  key: string;
  clase: InvestmentClass | null;
  label: string;
  color: string | null;
  bridge: InvestmentBridge;
  assets: ManualAssetDTO[];
  alertas: InvestmentAlert[];
}

interface AssetButtonsProps {
  row: SectionRow;
  today: string;
  onEditAsset: (assetId: string) => void;
}

interface AlertChipsProps {
  row: SectionRow;
  currency: Currency;
  onEditAsset: (assetId: string) => void;
  onAddValue: (assetId: string) => void;
}

interface AmountWithDateProps {
  amount: string;
  date: string;
}

const TOTAL_LABEL = "Total";
const CAPTION_SX = { display: "block", px: 0.75 };

const AssetButtons = ({ row, today, onEditAsset }: AssetButtonsProps) => {
  const items = row.assets.map((asset) => {
    const holding = isInstrumentAsset(asset) && (
      <Typography variant="caption" color="text.secondary" sx={CAPTION_SX}>{holdingLabel(asset, today)}</Typography>
    );
    return (
      <Box key={asset.id}>
        <Button size="small" aria-label={`editar ${asset.nombre}`} onClick={() => onEditAsset(asset.id)} sx={{ minWidth: 0, px: 0.75 }}>
          {asset.nombre}
        </Button>
        {holding}
      </Box>
    );
  });
  const bondNote = showsBondPaymentsNote(row.clase, row.assets) && (
    <Typography variant="caption" color="text.secondary" sx={CAPTION_SX}>{BOND_PAYMENTS_NOTE}</Typography>
  );
  return (
    <Box sx={{ ml: -0.75 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1 }}>{items}</Box>
      {bondNote}
    </Box>
  );
};

const AlertChips = ({ row, currency, onEditAsset, onAddValue }: AlertChipsProps) => {
  const varias = row.assets.length > 1;
  const nombreDe = (activoId: string): string | null =>
    (varias ? row.assets.find(({ id }) => id === activoId)?.nombre ?? null : null);
  const handlers = { edit: onEditAsset, value: onAddValue };
  const openAlert = (activoId: string) => handlers[alertAction(row.assets, activoId)](activoId);
  const chips = row.alertas.map((alerta) => (
    <Chip
      key={`${alerta.activoId}-${alerta.aviso}`}
      size="small"
      color="warning"
      variant="outlined"
      label={alertLabel(alerta, nombreDe(alerta.activoId), currency)}
      onClick={() => openAlert(alerta.activoId)}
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
  clases, total, assets, currency, desde, today, onEditAsset, onAddValue,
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
    clase: bridge.clase,
    label: classLabel(bridge.clase),
    color: colorOf(bridge.clase),
    bridge,
    assets: assets.filter(({ id }) => bridge.activoIds.includes(id)),
    alertas: bridge.alertas,
  }));
  const totalRow: SectionRow = { key: "total", clase: null, label: TOTAL_LABEL, color: null, bridge: total, assets: [], alertas: [] };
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
        ...(row.assets.length > 0 ? [{ label: "Inversiones", value: <AssetButtons row={row} today={today} onEditAsset={onEditAsset} /> }] : []),
      ];
      return (
        <RecordCard
          key={row.key}
          title={row.label}
          badge={<AlertChips row={row} currency={currency} onEditAsset={onEditAsset} onAddValue={onAddValue} />}
          highlights={highlights}
          details={details}
        />
      );
    });
    return <Box sx={recordListSx}>{cards}</Box>;
  }

  const tableRows = rows.map((row) => {
    const assetButtons = row.assets.length > 0 && <AssetButtons row={row} today={today} onEditAsset={onEditAsset} />;
    return (
      <TableRow key={row.key} sx={row.key === "total" ? { "& td": { fontWeight: 700, borderBottom: 0 } } : undefined}>
        <TableCell>
          <ClassName row={row} />
          {assetButtons}
          <AlertChips row={row} currency={currency} onEditAsset={onEditAsset} onAddValue={onAddValue} />
        </TableCell>
        <TableCell align="right">{inicioOf(row.bridge)}</TableCell>
        <TableCell align="right">{money(amountIn(row.bridge.aporteNeto, currency))}</TableCell>
        <TableCell align="right">{money(amountIn(row.bridge.hoy, currency))}</TableCell>
        <TableCell align="right">{result(row.bridge)}</TableCell>
      </TableRow>
    );
  });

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
