import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import type { DateView } from "@mui/x-date-pickers/models";
import { isoMonthFromPicker, isoMonthToPicker } from "../pickerDates.js";
import { useIsoPickerValue, type IsoPickerAdapter } from "./useIsoPickerValue.js";

interface MonthFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  helperText?: string;
  clearable?: boolean;
}

const MONTH_ADAPTER: IsoPickerAdapter = { toPicker: isoMonthToPicker, fromPicker: isoMonthFromPicker };
const MONTH_VIEWS: DateView[] = ["year", "month"];
const MONTH_FORMAT = "MMMM YYYY";

export const MonthField = ({ label, value, onChange, helperText, clearable = false }: MonthFieldProps) => {
  const { pickerValue, changePickerValue } = useIsoPickerValue(value, onChange, MONTH_ADAPTER);
  const slotProps = { textField: { fullWidth: true, helperText }, field: { clearable } };

  return (
    <DatePicker
      label={label}
      views={MONTH_VIEWS}
      openTo="month"
      format={MONTH_FORMAT}
      value={pickerValue}
      onChange={changePickerValue}
      slotProps={slotProps}
    />
  );
};
