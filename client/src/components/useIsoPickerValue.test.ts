import { describe, it, expect, afterEach } from "vitest";
import { useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import dayjs from "dayjs";
import { isoDateFromPicker, isoDateToPicker } from "../pickerDates.js";
import { useIsoPickerValue } from "./useIsoPickerValue.js";

const ADAPTER = { toPicker: isoDateToPicker, fromPicker: isoDateFromPicker };

const useParentDraft = (initial: string) => {
  const [value, setValue] = useState(initial);
  return { value, setValue, ...useIsoPickerValue(value, setValue, ADAPTER) };
};

const setup = (initial: string) => renderHook(() => useParentDraft(initial));

afterEach(() => cleanup());

describe("useIsoPickerValue", () => {
  it("arranca con la fecha recibida", () => {
    const { result } = setup("2026-06-10");
    expect(isoDateFromPicker(result.current.pickerValue)).toBe("2026-06-10");
  });

  it("una fecha completa se publica como AAAA-MM-DD", () => {
    const { result } = setup("2026-06-10");
    act(() => result.current.changePickerValue(dayjs(new Date(2026, 5, 11))));
    expect(result.current.value).toBe("2026-06-11");
  });

  it("una fecha a medio escribir se publica vacía y el selector la conserva", () => {
    const { result } = setup("2026-06-10");
    const halfTyped = dayjs("a medio escribir");
    act(() => result.current.changePickerValue(halfTyped));
    expect(result.current.value).toBe("");
    expect(result.current.pickerValue).toBe(halfTyped);
  });

  it("una fecha que cambia desde afuera reemplaza la del selector", () => {
    const { result } = setup("2026-06-10");
    act(() => result.current.changePickerValue(dayjs("a medio escribir")));
    act(() => result.current.setValue("2026-01-01"));
    expect(isoDateFromPicker(result.current.pickerValue)).toBe("2026-01-01");
  });
});
