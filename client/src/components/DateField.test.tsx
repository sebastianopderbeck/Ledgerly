import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { openPicker, pickerInput, typeInPicker } from "../testing/pickerField.js";
import { DateField } from "./DateField.js";

afterEach(() => cleanup());

describe("DateField", () => {
  it("muestra la fecha como día/mes/año", () => {
    const { container } = renderWithProviders(<DateField label="Fecha" value="2026-06-10" onChange={vi.fn()} />);
    expect(pickerInput(container, "Fecha")).toHaveValue("10/06/2026");
  });

  it("escribir una fecha la publica como AAAA-MM-DD", () => {
    const onChange = vi.fn();
    const { container } = renderWithProviders(<DateField label="Fecha" value="2026-06-10" onChange={onChange} />);
    typeInPicker(container, "Fecha", "11/06/2026");
    expect(onChange).toHaveBeenLastCalledWith("2026-06-11");
  });

  it("el calendario no deja elegir días después del máximo", async () => {
    const { container } = renderWithProviders(<DateField label="Fecha" value="2026-12-05" max="2026-12-05" onChange={vi.fn()} />);
    const calendar = await openPicker(container, "Fecha");
    expect(within(calendar).getByRole("gridcell", { name: "5" })).toBeEnabled();
    expect(within(calendar).getByRole("gridcell", { name: "6" })).toBeDisabled();
  });

  it("elegir un día en el calendario lo publica", async () => {
    const onChange = vi.fn();
    const { container } = renderWithProviders(<DateField label="Fecha" value="2026-06-10" onChange={onChange} />);
    const calendar = await openPicker(container, "Fecha");
    await userEvent.click(within(calendar).getByRole("gridcell", { name: "3" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-06-03");
  });

  it("deshabilitado no deja cambiar la fecha", () => {
    const { container } = renderWithProviders(<DateField label="Fecha" value="2026-06-10" disabled onChange={vi.fn()} />);
    expect(pickerInput(container, "Fecha")).toBeDisabled();
  });
});
