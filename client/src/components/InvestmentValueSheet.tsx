import type { ChangeEvent } from "react";
import { Alert, Box, Button, IconButton, List, ListItem, ListItemText, TextField, Typography } from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { Currency, ManualAssetDTO } from "@ledgerly/shared";
import { useUpdateManualAsset } from "../api/hooks.js";
import { formatMoney } from "../format.js";
import { VALUE_LABELS, correctionTitle, type ValuationRow } from "../investmentForms.js";
import { InvestmentAssetSelect } from "./InvestmentAssetSelect.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { iconTapTargetSx, tapTargetSx } from "./tapTarget.js";
import { useInvestmentValueForm } from "./useInvestmentValueForm.js";

interface InvestmentValueSheetProps {
  open: boolean;
  assets: ManualAssetDTO[];
  assetId?: string;
  today: string;
  onClose: () => void;
}

interface ValueFormProps {
  assets: ManualAssetDTO[];
  assetId?: string;
  today: string;
  onDone: () => void;
}

interface ValuationListProps {
  rows: ValuationRow[];
  currency: Currency;
  onCorrect: (fecha: string) => void;
}

const ValuationList = ({ rows, currency, onCorrect }: ValuationListProps) => {
  const items = rows.map(({ fecha, monto }) => (
    <ListItem
      key={fecha}
      disableGutters
      secondaryAction={(
        <IconButton edge="end" aria-label={`corregir valor del ${fecha}`} onClick={() => onCorrect(fecha)} sx={iconTapTargetSx}>
          <EditOutlinedIcon />
        </IconButton>
      )}
    >
      <ListItemText primary={`${fecha} · ${formatMoney(monto, currency)}`} />
    </ListItem>
  ));

  return (
    <Box>
      <Typography variant="subtitle2">Valores anotados</Typography>
      <List dense disablePadding aria-label="valores anotados">{items}</List>
    </Box>
  );
};

const ValueForm = ({ assets, assetId, today, onDone }: ValueFormProps) => {
  const {
    draft, options, currency, request, valuaciones, corrigiendo, setAssetId, setFecha, setValor, startCorrection,
    cancelCorrection,
  } = useInvestmentValueForm(assets, today, assetId);
  const { mutate, isPending, error } = useUpdateManualAsset();

  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeValor = (event: ChangeEvent<HTMLInputElement>) => setValor(event.target.value);
  const save = () => {
    if (request) mutate(request, { onSuccess: onDone });
  };

  const correctionHeading = corrigiendo && <Typography variant="subtitle2">{correctionTitle(corrigiendo)}</Typography>;
  const cancelButton = corrigiendo && (
    <Button fullWidth variant="outlined" onClick={cancelCorrection} sx={tapTargetSx}>Cancelar</Button>
  );
  const errorAlert = error && <Alert severity="error">{error.message}</Alert>;
  const list = valuaciones.length > 0 && <ValuationList rows={valuaciones} currency={currency} onCorrect={startCorrection} />;

  return (
    <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
      <InvestmentAssetSelect value={draft.assetId} options={options} onChange={setAssetId} />
      {correctionHeading}
      <TextField
        type="date"
        label="Fecha"
        value={draft.fecha}
        onChange={changeFecha}
        disabled={corrigiendo !== null}
        fullWidth
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }}
      />
      <TextField
        label={VALUE_LABELS[currency]}
        value={draft.valor}
        onChange={changeValor}
        fullWidth
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      {errorAlert}
      <Box sx={{ display: "flex", gap: 1 }}>
        {cancelButton}
        <Button fullWidth variant="contained" disabled={!request || isPending} onClick={save} sx={tapTargetSx}>
          Guardar
        </Button>
      </Box>
      {list}
    </Box>
  );
};

export const InvestmentValueSheet = ({ open, assets, assetId, today, onClose }: InvestmentValueSheetProps) => (
  <ResponsiveSheet open={open} onClose={onClose} title="Anotar valor">
    <ValueForm key={assetId ?? "libre"} assets={assets} assetId={assetId} today={today} onDone={onClose} />
  </ResponsiveSheet>
);
