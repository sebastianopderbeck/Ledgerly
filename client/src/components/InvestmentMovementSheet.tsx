import type { ChangeEvent, MouseEvent } from "react";
import { Alert, Box, Button, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { useAddInvestmentMovement } from "../api/hooks.js";
import { AMOUNT_LABELS, MOVEMENT_TYPE_LABELS, MOVEMENT_TYPES, VALUE_AFTER_LABEL, isMovementType } from "../investmentForms.js";
import { InvestmentAssetSelect } from "./InvestmentAssetSelect.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { tapTargetSx } from "./tapTarget.js";
import { useInvestmentMovementForm } from "./useInvestmentMovementForm.js";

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

const VALUE_AFTER_HELPER = "Opcional: si lo anotás, el aporte ya queda valuado.";

const typeButtons = MOVEMENT_TYPES.map((tipo) => (
  <ToggleButton key={tipo} value={tipo} sx={tapTargetSx}>{MOVEMENT_TYPE_LABELS[tipo]}</ToggleButton>
));

const MovementForm = ({ assets, assetId, today, onDone }: MovementFormProps) => {
  const { draft, options, currency, request, setAssetId, setTipo, setFecha, setMonto, setValor } =
    useInvestmentMovementForm(assets, today, assetId);
  const { mutate, isPending, error } = useAddInvestmentMovement();

  const changeTipo = (_event: MouseEvent<HTMLElement>, value: unknown) => {
    if (isMovementType(value)) setTipo(value);
  };
  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeMonto = (event: ChangeEvent<HTMLInputElement>) => setMonto(event.target.value);
  const changeValor = (event: ChangeEvent<HTMLInputElement>) => setValor(event.target.value);
  const save = () => {
    if (request) mutate(request, { onSuccess: onDone });
  };

  const errorAlert = error && <Alert severity="error">{error.message}</Alert>;

  return (
    <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
      <InvestmentAssetSelect value={draft.assetId} options={options} onChange={setAssetId} />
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
        fullWidth
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      <TextField
        label={VALUE_AFTER_LABEL}
        value={draft.valor}
        onChange={changeValor}
        fullWidth
        helperText={VALUE_AFTER_HELPER}
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      {errorAlert}
      <Button fullWidth variant="contained" disabled={!request || isPending} onClick={save} sx={tapTargetSx}>
        Guardar
      </Button>
    </Box>
  );
};

export const InvestmentMovementSheet = ({ open, assets, assetId, today, onClose }: InvestmentMovementSheetProps) => (
  <ResponsiveSheet open={open} onClose={onClose} title="Anotar aporte">
    <MovementForm key={assetId ?? "libre"} assets={assets} assetId={assetId} today={today} onDone={onClose} />
  </ResponsiveSheet>
);
