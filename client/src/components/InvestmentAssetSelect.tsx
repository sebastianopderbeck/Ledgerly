import type { ChangeEvent } from "react";
import { MenuItem, TextField } from "@mui/material";
import type { InvestmentOption } from "../investmentForms.js";

interface InvestmentAssetSelectProps {
  value: string;
  options: InvestmentOption[];
  onChange: (assetId: string) => void;
}

export const InvestmentAssetSelect = ({ value, options, onChange }: InvestmentAssetSelectProps) => {
  const items = options.map(({ id, label }) => <MenuItem key={id} value={id}>{label}</MenuItem>);
  const change = (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value);

  return (
    <TextField select label="Inversión" value={value} onChange={change} fullWidth>
      {items}
    </TextField>
  );
};
