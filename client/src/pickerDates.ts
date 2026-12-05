import dayjs, { type Dayjs } from "dayjs";

const ISO_DATE_FORMAT = "YYYY-MM-DD";
const ISO_MONTH_FORMAT = "YYYY-MM";

const toPicker = (value: string): Dayjs | null => {
  if (!value) return null;
  const picked = dayjs(value);
  return picked.isValid() ? picked : null;
};

const fromPicker = (value: Dayjs | null, format: string): string =>
  (value?.isValid() ? value.format(format) : "");

export const isoDateToPicker = (fecha: string): Dayjs | null => toPicker(fecha);

export const isoDateFromPicker = (value: Dayjs | null): string => fromPicker(value, ISO_DATE_FORMAT);

export const isoMonthToPicker = (mes: string): Dayjs | null => (mes ? toPicker(`${mes}-01`) : null);

export const isoMonthFromPicker = (value: Dayjs | null): string => fromPicker(value, ISO_MONTH_FORMAT);
