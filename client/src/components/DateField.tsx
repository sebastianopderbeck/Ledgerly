import { useMemo } from "react";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { isoDateFromPicker, isoDateToPicker } from "../pickerDates.js";
import { useIsoPickerValue, type IsoPickerAdapter } from "./useIsoPickerValue.js";

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: string;
  disabled?: boolean;
}

const DATE_ADAPTER: IsoPickerAdapter = { toPicker: isoDateToPicker, fromPicker: isoDateFromPicker };
const SLOT_PROPS = { textField: { fullWidth: true } };

export const DateField = ({ label, value, onChange, max = "", disabled = false }: DateFieldProps) => {
  const { pickerValue, changePickerValue } = useIsoPickerValue(value, onChange, DATE_ADAPTER);
  const maxDate = useMemo(() => isoDateToPicker(max) ?? undefined, [max]);

  return (
    <DatePicker
      label={label}
      value={pickerValue}
      onChange={changePickerValue}
      maxDate={maxDate}
      disabled={disabled}
      slotProps={SLOT_PROPS}
    />
  );
};
