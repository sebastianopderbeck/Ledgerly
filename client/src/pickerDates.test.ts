import { describe, it, expect } from "vitest";
import dayjs from "dayjs";
import { isoDateFromPicker, isoDateToPicker, isoMonthFromPicker, isoMonthToPicker } from "./pickerDates.js";

describe("fechas del selector", () => {
  it("isoDateToPicker convierte la fecha guardada en el día local", () => {
    const picked = isoDateToPicker("2026-06-10");
    expect(picked?.year()).toBe(2026);
    expect(picked?.month()).toBe(5);
    expect(picked?.date()).toBe(10);
  });

  it("isoDateToPicker da null para una fecha vacía o que no se puede leer", () => {
    expect(isoDateToPicker("")).toBeNull();
    expect(isoDateToPicker("no es fecha")).toBeNull();
  });

  it("isoDateFromPicker vuelve al texto AAAA-MM-DD", () => {
    expect(isoDateFromPicker(dayjs(new Date(2026, 0, 5)))).toBe("2026-01-05");
  });

  it("isoDateFromPicker da vacío sin fecha o con una fecha a medio escribir", () => {
    expect(isoDateFromPicker(null)).toBe("");
    expect(isoDateFromPicker(dayjs("fecha incompleta"))).toBe("");
  });
});

describe("meses del selector", () => {
  it("isoMonthToPicker convierte el mes guardado en su primer día", () => {
    const picked = isoMonthToPicker("2026-11");
    expect(picked?.year()).toBe(2026);
    expect(picked?.month()).toBe(10);
    expect(picked?.date()).toBe(1);
  });

  it("isoMonthToPicker da null para un mes vacío", () => {
    expect(isoMonthToPicker("")).toBeNull();
  });

  it("isoMonthFromPicker vuelve al texto AAAA-MM sin importar el día", () => {
    expect(isoMonthFromPicker(dayjs(new Date(2027, 0, 20)))).toBe("2027-01");
  });

  it("isoMonthFromPicker da vacío sin mes o con uno a medio escribir", () => {
    expect(isoMonthFromPicker(null)).toBe("");
    expect(isoMonthFromPicker(dayjs("mes incompleto"))).toBe("");
  });
});
