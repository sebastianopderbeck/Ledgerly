import type { ChangeEvent } from "react";
import { InputAdornment, TextField } from "@mui/material";
import { QUANTITY_LABEL } from "../instruments.js";

interface QuantityFieldProps {
  value: string;
  unit: string;
  hint: string;
  error: string | null;
  onChange: (texto: string) => void;
}

export const QuantityField = ({ value, unit, hint, error, onChange }: QuantityFieldProps) => {
  const change = (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value);
  const hasError = error !== null;
  const helperText = error ?? hint;

  return (
    <TextField
      label={QUANTITY_LABEL}
      value={value}
      onChange={change}
      fullWidth
      error={hasError}
      helperText={helperText}
      slotProps={{
        htmlInput: { inputMode: "decimal" },
        input: { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> },
      }}
    />
  );
};
