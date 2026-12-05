import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { openPicker, pickerInput } from "../testing/pickerField.js";
import { MonthField } from "./MonthField.js";

afterEach(() => cleanup());

describe("MonthField", () => {
  it("muestra el mes en palabras con el año", () => {
    const { container } = renderWithProviders(<MonthField label="Desde" value="2026-06" onChange={vi.fn()} />);
    expect(pickerInput(container, "Desde")).toHaveValue("junio 2026");
  });

  it("elegir un mes en el calendario lo publica como AAAA-MM", async () => {
    const onChange = vi.fn();
    const { container } = renderWithProviders(<MonthField label="Desde" value="2026-06" onChange={onChange} />);
    const calendar = await openPicker(container, "Desde");
    await userEvent.click(within(calendar).getByRole("radio", { name: "noviembre" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-11");
  });

  it("muestra el texto de ayuda", () => {
    renderWithProviders(<MonthField label="Hasta" value="" helperText="Dejá vacío mientras lo sigas pagando" onChange={vi.fn()} />);
    expect(screen.getByText("Dejá vacío mientras lo sigas pagando")).toBeInTheDocument();
  });

  it("si se puede vaciar, Vaciar publica el mes vacío", async () => {
    const onChange = vi.fn();
    renderWithProviders(<MonthField label="Hasta" value="2026-10" clearable onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Vaciar" }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("si no se puede vaciar no ofrece Vaciar", () => {
    renderWithProviders(<MonthField label="Desde" value="2026-10" onChange={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Vaciar" })).not.toBeInTheDocument();
  });
});
