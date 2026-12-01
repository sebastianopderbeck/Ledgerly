import { useRef, type ChangeEvent, type MouseEvent } from "react";
import {
  Alert, Box, Button, IconButton, List, ListItem, ListItemText, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { Currency, InvestmentMovementDTO, ManualAssetDTO } from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import {
  AMOUNT_LABELS, MOVEMENT_TYPE_LABELS, MOVEMENT_TYPES, VALUE_AFTER_LABEL, deleteMovementMessage, isMovementType,
  movementCorrectionTitle,
} from "../investmentForms.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { InvestmentAssetSelect } from "./InvestmentAssetSelect.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { iconTapTargetSx, tapTargetSx } from "./tapTarget.js";
import { useInvestmentMovementSheet } from "./useInvestmentMovementSheet.js";

interface InvestmentMovementSheetProps {
  open: boolean;
  assets: ManualAssetDTO[];
  assetId?: string;
  today: string;
  onClose: () => void;
}

interface MovementFormProps {
  assets: ManualAssetDTO[];
  assetId?: string;
  today: string;
  onDone: () => void;
}

interface MovementListProps {
  rows: InvestmentMovementDTO[];
  currency: Currency;
  deleting: boolean;
  onCorrect: (movementId: string) => void;
  onDelete: (movementId: string) => void;
}

const VALUE_AFTER_HELPER = "Opcional: si lo anotás, el aporte ya queda valuado.";
const MOVEMENT_ROW_SX = { pr: 11 };

const typeButtons = MOVEMENT_TYPES.map((tipo) => (
  <ToggleButton key={tipo} value={tipo} sx={tapTargetSx}>{MOVEMENT_TYPE_LABELS[tipo]}</ToggleButton>
));

const MovementList = ({ rows, currency, deleting, onCorrect, onDelete }: MovementListProps) => {
  const items = rows.map(({ id, fecha, tipo, monto }) => {
    const nombre = MOVEMENT_TYPE_LABELS[tipo].toLowerCase();
    return (
      <ListItem
        key={id}
        disableGutters
        sx={MOVEMENT_ROW_SX}
        secondaryAction={(
          <>
            <IconButton aria-label={`corregir ${nombre} del ${fecha}`} onClick={() => onCorrect(id)} sx={iconTapTargetSx}>
              <EditOutlinedIcon />
            </IconButton>
            <IconButton
              aria-label={`borrar ${nombre} del ${fecha}`}
              disabled={deleting}
              onClick={() => onDelete(id)}
              sx={iconTapTargetSx}
            >
              <DeleteOutlineIcon />
            </IconButton>
          </>
        )}
      >
        <ListItemText primary={`${fecha} · ${MOVEMENT_TYPE_LABELS[tipo]} · ${formatMoney(monto, currency)}`} />
      </ListItem>
    );
  });

  return (
    <Box>
      <Typography variant="subtitle2">Aportes y retiros</Typography>
      <List dense disablePadding aria-label="aportes y retiros">{items}</List>
    </Box>
  );
};

const MovementForm = ({ assets, assetId, today, onDone }: MovementFormProps) => {
  const {
    draft, options, currency, movimientos, corrigiendo, pending, canSave, saving, deleting, error, setTipo, setFecha,
    setMonto, setValor, selectAsset, correct, cancelCorrection, save, askDelete, cancelDelete, confirmDelete,
  } = useInvestmentMovementSheet(assets, today, assetId, onDone);
  const montoRef = useRef<HTMLInputElement>(null);

  const changeTipo = (_event: MouseEvent<HTMLElement>, value: unknown) => {
    if (isMovementType(value)) setTipo(value);
  };
  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeMonto = (event: ChangeEvent<HTMLInputElement>) => setMonto(event.target.value);
  const changeValor = (event: ChangeEvent<HTMLInputElement>) => setValor(event.target.value);
  const correctAndFocus = (movementId: string) => {
    correct(movementId);
    montoRef.current?.focus();
  };

  const correctionHeading = corrigiendo && (
    <Typography variant="subtitle2">{movementCorrectionTitle(corrigiendo)}</Typography>
  );
  const valueAfterField = !corrigiendo && (
    <TextField
      label={VALUE_AFTER_LABEL}
      value={draft.valor}
      onChange={changeValor}
      fullWidth
      helperText={VALUE_AFTER_HELPER}
      slotProps={{ htmlInput: { inputMode: "decimal" } }}
    />
  );
  const cancelButton = corrigiendo && (
    <Button fullWidth variant="outlined" onClick={cancelCorrection} sx={tapTargetSx}>Cancelar</Button>
  );
  const errorAlert = error && <Alert severity="error">{error.message}</Alert>;
  const list = movimientos.length > 0 && (
    <MovementList rows={movimientos} currency={currency} deleting={deleting} onCorrect={correctAndFocus} onDelete={askDelete} />
  );
  const deleteMessage = pending ? deleteMovementMessage(pending, currency) : "";

  return (
    <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
      <InvestmentAssetSelect value={draft.assetId} options={options} onChange={selectAsset} />
      {correctionHeading}
      <ToggleButtonGroup exclusive fullWidth aria-label="tipo de movimiento" value={draft.tipo} onChange={changeTipo}>
        {typeButtons}
      </ToggleButtonGroup>
      <TextField
        type="date"
        label="Fecha"
        value={draft.fecha}
        onChange={changeFecha}
        fullWidth
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }}
      />
      <TextField
        label={AMOUNT_LABELS[currency]}
        value={draft.monto}
        onChange={changeMonto}
        inputRef={montoRef}
        fullWidth
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      {valueAfterField}
      {errorAlert}
      <Box sx={{ display: "flex", gap: 1 }}>
        {cancelButton}
        <Button fullWidth variant="contained" disabled={!canSave || saving} onClick={save} sx={tapTargetSx}>
          Guardar
        </Button>
      </Box>
      {list}
      <ConfirmDialog
        open={pending !== null}
        title="Borrar movimiento"
        message={deleteMessage}
        confirmLabel="Borrar"
        onConfirm={confirmDelete}
        onClose={cancelDelete}
      />
    </Box>
  );
};

export const InvestmentMovementSheet = ({ open, assets, assetId, today, onClose }: InvestmentMovementSheetProps) => (
  <ResponsiveSheet open={open} onClose={onClose} title="Anotar aporte">
    <MovementForm key={assetId ?? "libre"} assets={assets} assetId={assetId} today={today} onDone={onClose} />
  </ResponsiveSheet>
);
