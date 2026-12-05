import type { ReactNode } from "react";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { esES, type PickersLocaleText } from "@mui/x-date-pickers/locales";
import "dayjs/locale/es";

interface DatePickersProviderProps {
  children: ReactNode;
}

const LOCALE_TEXT: Partial<PickersLocaleText> = {
  ...esES.components.MuiLocalizationProvider.defaultProps.localeText,
  openDatePickerDialogue: (formattedDate) => (formattedDate ? `Elegí la fecha; la elegida es ${formattedDate}` : "Elegí la fecha"),
  dateTableLabel: "elegí la fecha",
  calendarViewSwitchingButtonAriaLabel: (view) =>
    (view === "year" ? "Está abierta la vista de años: cambiá a la del calendario" : "Está abierta la vista del calendario: cambiá a la de años"),
  fieldClearLabel: "Vaciar",
  day: "Día",
  weekDay: "Día de la semana",
};

export const DatePickersProvider = ({ children }: DatePickersProviderProps) => (
  <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={LOCALE_TEXT}>
    {children}
  </LocalizationProvider>
);
