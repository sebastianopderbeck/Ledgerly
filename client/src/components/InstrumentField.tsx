import { Autocomplete, TextField } from "@mui/material";
import type { InstrumentOptionDTO } from "@ledgerly/shared";
import { INSTRUMENT_LABEL, NO_INSTRUMENT_LABEL } from "../instruments.js";

interface InstrumentFieldProps {
  options: InstrumentOptionDTO[];
  value: InstrumentOptionDTO | null;
  loading: boolean;
  disabled?: boolean;
  onChange: (value: InstrumentOptionDTO | null) => void;
}

const optionKey = ({ fuente, ticker }: InstrumentOptionDTO): string => `${fuente}:${ticker}`;

export const InstrumentField = ({ options, value, loading, disabled = false, onChange }: InstrumentFieldProps) => (
  <Autocomplete
    options={options}
    value={value}
    loading={loading}
    disabled={disabled}
    onChange={(_event, selected) => onChange(selected)}
    getOptionLabel={({ ticker }) => ticker}
    getOptionKey={optionKey}
    isOptionEqualToValue={(option, selected) => optionKey(option) === optionKey(selected)}
    renderInput={(params) => (
      <TextField {...params} label={INSTRUMENT_LABEL} placeholder={NO_INSTRUMENT_LABEL} />
    )}
    fullWidth
  />
);
