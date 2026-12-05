import { useState } from "react";
import type { Dayjs } from "dayjs";

export interface IsoPickerAdapter {
  toPicker: (value: string) => Dayjs | null;
  fromPicker: (value: Dayjs | null) => string;
}

interface IsoPickerValue {
  pickerValue: Dayjs | null;
  changePickerValue: (value: Dayjs | null) => void;
}

export const useIsoPickerValue = (
  value: string,
  onChange: (value: string) => void,
  { toPicker, fromPicker }: IsoPickerAdapter,
): IsoPickerValue => {
  const [pickerValue, setPickerValue] = useState<Dayjs | null>(() => toPicker(value));
  const [published, setPublished] = useState(value);

  if (value !== published) {
    setPublished(value);
    setPickerValue(toPicker(value));
  }

  const changePickerValue = (next: Dayjs | null) => {
    const iso = fromPicker(next);
    setPickerValue(next);
    setPublished(iso);
    onChange(iso);
  };

  return { pickerValue, changePickerValue };
};
