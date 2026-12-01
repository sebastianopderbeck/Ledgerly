import { useRef, type ChangeEvent } from "react";
import { Alert, Box, Button, IconButton, List, ListItem, ListItemText, TextField, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { Currency, ManualAssetDTO } from "@ledgerly/shared";
import { useUpdateManualAsset } from "../api/hooks.js";
import { formatMoney } from "../format.js";
import { VALUE_LABELS, correctionTitle, deleteValuationMessage, type ValuationRow } from "../investmentForms.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { InvestmentAssetSelect } from "./InvestmentAssetSelect.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { iconTapTargetSx, tapTargetSx } from "./tapTarget.js";
import { useInvestmentValueForm } from "./useInvestmentValueForm.js";
import { useValuationDeletion } from "./useValuationDeletion.js";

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

const VALUATION_ROW_SX = { pr: 11 };

interface ValuationListProps {
  rows: ValuationRow[];
  currency: Currency;
  onCorrect: (fecha: string) => void;
  onDelete: (fecha: string) => void;
}

const ValuationList = ({ rows, currency, onCorrect, onDelete }: ValuationListProps) => {
  const items = rows.map(({ fecha, monto, borrable }) => (
    <ListItem
      key={fecha}
      disableGutters
      sx={VALUATION_ROW_SX}
      secondaryAction={(
        <>
          <IconButton aria-label={`corregir valor del ${fecha}`} onClick={() => onCorrect(fecha)} sx={iconTapTargetSx}>
            <EditOutlinedIcon />
          </IconButton>
          {borrable && (
            <IconButton aria-label={`borrar valor del ${fecha}`} onClick={() => onDelete(fecha)} sx={iconTapTargetSx}>
              <DeleteOutlineIcon />
            </IconButton>
          )}
        </>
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
    cancelCorrection, forgetValuation,
  } = useInvestmentValueForm(assets, today, assetId);
  const { mutate, isPending, error } = useUpdateManualAsset();
  const {
    pending, error: deleteError, askDelete, cancelDelete, confirmDelete,
  } = useValuationDeletion(draft.assetId, valuaciones, forgetValuation);
  const valorRef = useRef<HTMLInputElement>(null);

  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeValor = (event: ChangeEvent<HTMLInputElement>) => setValor(event.target.value);
  const save = () => {
    if (request) mutate(request, { onSuccess: onDone });
  };
  const correct = (fecha: string) => {
    startCorrection(fecha);
    valorRef.current?.focus();
  };

  const correctionHeading = corrigiendo && <Typography variant="subtitle2">{correctionTitle(corrigiendo)}</Typography>;
  const cancelButton = corrigiendo && (
    <Button fullWidth variant="outlined" onClick={cancelCorrection} sx={tapTargetSx}>Cancelar</Button>
  );
  const saveOrDeleteError = error ?? deleteError;
  const errorAlert = saveOrDeleteError && <Alert severity="error">{saveOrDeleteError.message}</Alert>;
  const list = valuaciones.length > 0 && (
    <ValuationList rows={valuaciones} currency={currency} onCorrect={correct} onDelete={askDelete} />
  );
  const deleteMessage = pending ? deleteValuationMessage(pending, currency) : "";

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
        inputRef={valorRef}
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
      <ConfirmDialog
        open={pending !== null}
        title="Borrar valor"
        message={deleteMessage}
        confirmLabel="Borrar"
        onConfirm={confirmDelete}
        onClose={cancelDelete}
      />
    </Box>
  );
};

export const InvestmentValueSheet = ({ open, assets, assetId, today, onClose }: InvestmentValueSheetProps) => (
  <ResponsiveSheet open={open} onClose={onClose} title="Anotar valor">
    <ValueForm key={assetId ?? "libre"} assets={assets} assetId={assetId} today={today} onDone={onClose} />
  </ResponsiveSheet>
);
