import type { ChangeEvent } from "react";
import { Alert, Box, Button, TextField } from "@mui/material";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { useUpdateManualAsset } from "../api/hooks.js";
import { VALUE_LABELS } from "../investmentForms.js";
import { InvestmentAssetSelect } from "./InvestmentAssetSelect.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { tapTargetSx } from "./tapTarget.js";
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

const ValueForm = ({ assets, assetId, today, onDone }: ValueFormProps) => {
  const { draft, options, currency, request, setAssetId, setFecha, setValor } = useInvestmentValueForm(assets, today, assetId);
  const { mutate, isPending, error } = useUpdateManualAsset();

  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeValor = (event: ChangeEvent<HTMLInputElement>) => setValor(event.target.value);
  const save = () => {
    if (request) mutate(request, { onSuccess: onDone });
  };

  const errorAlert = error && <Alert severity="error">{error.message}</Alert>;

  return (
    <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
      <InvestmentAssetSelect value={draft.assetId} options={options} onChange={setAssetId} />
      <TextField
        type="date"
        label="Fecha"
        value={draft.fecha}
        onChange={changeFecha}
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
      <Button fullWidth variant="contained" disabled={!request || isPending} onClick={save} sx={tapTargetSx}>
        Guardar
      </Button>
    </Box>
  );
};

export const InvestmentValueSheet = ({ open, assets, assetId, today, onClose }: InvestmentValueSheetProps) => (
  <ResponsiveSheet open={open} onClose={onClose} title="Anotar valor">
    <ValueForm key={assetId ?? "libre"} assets={assets} assetId={assetId} today={today} onDone={onClose} />
  </ResponsiveSheet>
);
