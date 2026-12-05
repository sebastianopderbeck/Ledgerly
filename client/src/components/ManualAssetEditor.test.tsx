import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { openPicker, pickerInput, typeInPicker } from "../testing/pickerField.js";
import { emulateMobile } from "../testing/viewport.js";
import { ManualAssetEditor } from "./ManualAssetEditor.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TODAY = "2026-10-03";
const TODAY_SHOWN = "03/10/2026";

const ahorros: ManualAssetDTO = {
  id: "a-ahorros", nombre: "Ahorros", tipo: "ahorro", moneda: "USD", clase: null, movimientos: [], instrumento: null,
  valuaciones: [{ fecha: "2026-08-01", monto: 4000 }, { fecha: "2026-10-01", monto: 5000 }],
};

const YEAR_START = "2026-01-01";
const YEAR_START_SHOWN = "01/01/2026";

const binance: ManualAssetDTO = {
  id: "a-bin", nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto",
  valuaciones: [{ fecha: "2026-06-10", monto: 3000 }],
  movimientos: [
    { id: "m1", fecha: "2026-06-10", tipo: "aporte", monto: 500, cantidad: null },
    { id: "m2", fecha: "2026-07-01", tipo: "retiro", monto: 100, cantidad: null },
  ],
  instrumento: null,
};

interface SetupOptions {
  asset?: ManualAssetDTO | null;
  error?: string | null;
  presetTipo?: ManualAssetDTO["tipo"];
}

const setup = ({ asset = null, error = null, presetTipo }: SetupOptions = {}) => {
  const handlers = {
    onClose: vi.fn(), onSave: vi.fn(), onDelete: vi.fn(), onDeleteValuation: vi.fn(), onDeleteMovement: vi.fn(),
  };
  renderWithProviders(
    <ManualAssetEditor
      open
      asset={asset}
      today={TODAY}
      yearStart={YEAR_START}
      presetTipo={presetTipo}
      error={error}
      saving={false}
      {...handlers}
    />,
  );
  const sheet = screen.getByRole("dialog", { name: asset ? "Editar activo" : "Nuevo activo" });
  return { ...handlers, sheet };
};

describe("ManualAssetEditor para un activo nuevo", () => {
  it("Guardar se habilita con nombre y valor válidos y manda el alta", async () => {
    const { sheet, onSave } = setup();
    const save = within(sheet).getByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Nombre" }), "Caja de ahorro");
    expect(save).toBeDisabled();
    const value = within(sheet).getByRole("textbox", { name: "Valor en pesos" });
    await userEvent.type(value, "abc");
    expect(save).toBeDisabled();
    await userEvent.clear(value);
    await userEvent.type(value, "1.500,50");
    expect(save).toBeEnabled();
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledWith({
      kind: "create",
      body: { nombre: "Caja de ahorro", tipo: "cuenta", moneda: "ARS", valuacion: { fecha: TODAY, monto: 1500.5 } },
    });
  });

  it("elegir Dólares cambia la moneda y la etiqueta del valor", async () => {
    const { sheet } = setup();
    await userEvent.click(within(sheet).getByRole("button", { name: "Dólares" }));
    expect(within(sheet).getByRole("button", { name: "Dólares" })).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).getByRole("textbox", { name: "Valor en dólares" })).toBeInTheDocument();
  });

  it("la fecha arranca en hoy y no deja elegir días futuros", async () => {
    const { sheet } = setup();
    expect(pickerInput(sheet, "Fecha de valuación")).toHaveValue(TODAY_SHOWN);
    const calendar = await openPicker(sheet, "Fecha de valuación");
    expect(within(calendar).getByRole("gridcell", { name: "3" })).toBeEnabled();
    expect(within(calendar).getByRole("gridcell", { name: "4" })).toBeDisabled();
  });

  it("vaciar la fecha deshabilita Guardar", async () => {
    const { sheet } = setup();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Nombre" }), "Caja");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "100");
    typeInPicker(sheet, "Fecha de valuación", "");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("no ofrece Borrar ni historial", () => {
    const { sheet } = setup();
    expect(within(sheet).queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole("list", { name: "valuaciones" })).not.toBeInTheDocument();
  });
});

describe("ManualAssetEditor para editar", () => {
  it("trae el valor de la última valuación y no deja cambiar la moneda", () => {
    const { sheet } = setup({ asset: ahorros });
    expect(within(sheet).getByRole("textbox", { name: "Nombre" })).toHaveValue("Ahorros");
    expect(within(sheet).getByRole("textbox", { name: "Valor en dólares" })).toHaveValue("5.000");
    expect(within(sheet).getByRole("button", { name: "Pesos" })).toBeDisabled();
    expect(within(sheet).getByRole("button", { name: "Dólares" })).toBeDisabled();
    expect(within(sheet).getByText("La moneda no se puede cambiar")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("lista las valuaciones de la más nueva a la más vieja y borra una", async () => {
    const { sheet, onDeleteValuation } = setup({ asset: ahorros });
    const history = within(sheet).getByRole("list", { name: "valuaciones" });
    const rows = within(history).getAllByRole("listitem").map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("2026-10-01");
    expect(rows[1]).toContain("2026-08-01");
    await userEvent.click(within(sheet).getByRole("button", { name: "borrar valuación del 2026-08-01" }));
    expect(onDeleteValuation).toHaveBeenCalledWith("2026-08-01");
  });

  it("con una sola valuación no muestra el historial", () => {
    const { sheet } = setup({ asset: { ...ahorros, valuaciones: [{ fecha: "2026-10-01", monto: 5000 }] } });
    expect(within(sheet).queryByRole("list", { name: "valuaciones" })).not.toBeInTheDocument();
  });

  it("Borrar pide borrar el activo", async () => {
    const { sheet, onDelete, onSave } = setup({ asset: ahorros });
    await userEvent.click(within(sheet).getByRole("button", { name: "Borrar" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("muestra el error del server", () => {
    const { sheet } = setup({ asset: ahorros, error: "Activo no encontrado" });
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Activo no encontrado");
  });
});

describe("ManualAssetEditor en mobile", () => {
  it("es una hoja desde abajo con teclado decimal para el valor", () => {
    emulateMobile();
    const { sheet } = setup();
    expect(sheet.closest(".MuiDrawer-root")).not.toBeNull();
    expect(within(sheet).getByRole("textbox", { name: "Valor en pesos" })).toHaveAttribute("inputmode", "decimal");
  });
});

describe("ManualAssetEditor para inversiones", () => {
  const chooseType = async (sheet: HTMLElement, label: string) => {
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Tipo" }));
    await userEvent.click(await screen.findByRole("option", { name: label }));
  };

  it("al elegir Inversiones pide la clase y el origen, y La pongo ahora manda el aporte", async () => {
    const { sheet, onSave } = setup();
    expect(within(sheet).queryByRole("combobox", { name: "Clase" })).not.toBeInTheDocument();
    await chooseType(sheet, "Inversiones");
    const origen = within(sheet).getByRole("group", { name: "origen" });
    expect(within(origen).getByRole("button", { name: "Ya la tenía al empezar el año" })).toHaveAttribute("aria-pressed", "true");
    expect(pickerInput(sheet, "Fecha de valuación")).toHaveValue(YEAR_START_SHOWN);
    await userEvent.click(within(origen).getByRole("button", { name: "La pongo ahora" }));
    expect(pickerInput(sheet, "Fecha de valuación")).toHaveValue(TODAY_SHOWN);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Nombre" }), "Binance");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "1.000");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Clase" }));
    await userEvent.click(await screen.findByRole("option", { name: "Cripto" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(onSave).toHaveBeenCalledWith({
      kind: "create",
      body: {
        nombre: "Binance", tipo: "inversion", moneda: "ARS", clase: "cripto", aporteInicial: true,
        valuacion: { fecha: TODAY, monto: 1000 },
      },
    });
  });

  it("con el tipo preelegido arranca como inversión al 1 de enero", () => {
    const { sheet } = setup({ presetTipo: "inversion" });
    expect(within(sheet).getByRole("combobox", { name: "Tipo" })).toHaveTextContent("Inversiones");
    expect(pickerInput(sheet, "Fecha de valuación")).toHaveValue(YEAR_START_SHOWN);
  });

  it("al editar lista los aportes y retiros y borra uno", async () => {
    const { sheet, onDeleteMovement } = setup({ asset: binance });
    expect(within(sheet).queryByRole("group", { name: "origen" })).not.toBeInTheDocument();
    const list = within(sheet).getByRole("list", { name: "aportes y retiros" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(within(sheet).getByRole("button", { name: /^borrar retiro del 2026-07-01/ }));
    expect(onDeleteMovement).toHaveBeenCalledWith("m2");
  });

  it("una inversión vieja sin clase no se guarda hasta elegirla", async () => {
    const { sheet } = setup({ asset: { ...binance, clase: null, movimientos: [] } });
    const value = within(sheet).getByRole("textbox", { name: "Valor en dólares" });
    await userEvent.clear(value);
    await userEvent.type(value, "3.500");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Clase" }));
    await userEvent.click(await screen.findByRole("option", { name: "Bonos" }));
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeEnabled();
  });
});

describe("ManualAssetEditor con instrumento", () => {
  const GGAL = { ticker: "GGAL", fuente: "acciones" } as const;

  const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  const stubFetch = (price: () => Response) => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("/price")
      ? price()
      : jsonResponse([GGAL, { ticker: "YPFD", fuente: "acciones" }]))));
  };

  const priceOk = () => jsonResponse({ fecha: "2026-12-03", precio: 4625, unidad: 1 });

  const pickInstrument = async (sheet: HTMLElement) => {
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Tipo" }));
    await userEvent.click(await screen.findByRole("option", { name: "Inversiones" }));
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Clase" }));
    await userEvent.click(await screen.findByRole("option", { name: "Acciones" }));
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Instrumento" }));
    await userEvent.click(await screen.findByRole("option", { name: "GGAL" }));
  };

  const instrumentAsset: ManualAssetDTO = {
    id: "a-ggal", nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones", movimientos: [],
    valuaciones: [{ fecha: "2026-06-10", monto: 3000 }, { fecha: "2026-07-10", monto: 3500 }],
    instrumento: { ticker: "GGAL", fuente: "acciones", desde: "2026-06-10", cantidadInicial: 40, ultimoPrecio: null, pendiente: false },
  };

  it("al elegir un instrumento propone la cantidad con el precio del día", async () => {
    stubFetch(priceOk);
    const { sheet, onSave } = setup();
    await pickInstrument(sheet);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "500.000");
    expect(await within(sheet).findByDisplayValue("108")).toBeInTheDocument();
    expect(within(sheet).getByRole("textbox", { name: "Cantidad" })).toHaveValue("108");
    expect(await within(sheet).findByText(/cierre del 03\/12/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(onSave).toHaveBeenCalledWith({
      kind: "create",
      body: {
        nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones",
        valuacion: { fecha: YEAR_START, monto: 500000 },
        instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 108 },
      },
    });
  });

  it("si edito la cantidad no se recalcula al cambiar el monto", async () => {
    stubFetch(priceOk);
    const { sheet } = setup();
    await pickInstrument(sheet);
    const value = within(sheet).getByRole("textbox", { name: "Valor en pesos" });
    await userEvent.type(value, "500.000");
    await within(sheet).findByDisplayValue("108");
    const quantity = within(sheet).getByRole("textbox", { name: "Cantidad" });
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "100");
    await userEvent.type(value, "0");
    expect(quantity).toHaveValue("100");
  });

  it("un instrumento sin historial avisa y no deja guardar con instrumento", async () => {
    stubFetch(() => jsonResponse({ error: "Ese instrumento no tiene precios para esa fecha" }, 404));
    const { sheet } = setup();
    await pickInstrument(sheet);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "500.000");
    expect(await within(sheet).findByText("Ese instrumento no tiene precios para esa fecha")).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "100");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("con la fuente caída se guarda la cantidad escrita a mano", async () => {
    stubFetch(() => jsonResponse({ error: "La fuente de precios no responde" }, 503));
    const { sheet, onSave } = setup();
    await pickInstrument(sheet);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "500.000");
    expect(await within(sheet).findByText("La fuente de precios no responde")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "100");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(onSave).toHaveBeenCalledWith({
      kind: "create",
      body: {
        nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones",
        valuacion: { fecha: YEAR_START, monto: 500000 },
        instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 100 },
      },
    });
  });

  it("con el precio cargando se puede guardar la cantidad escrita a mano", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => (url.includes("/price")
      ? new Promise<Response>(() => undefined)
      : Promise.resolve(jsonResponse([GGAL])))));
    const { sheet } = setup();
    await pickInstrument(sheet);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor en pesos" }), "500.000");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "100");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("editar una inversión con instrumento bloquea tipo y clase y lo avisa", () => {
    stubFetch(priceOk);
    const { sheet } = setup({ asset: instrumentAsset });
    expect(within(sheet).getByRole("combobox", { name: "Tipo" })).toHaveAttribute("aria-disabled", "true");
    expect(within(sheet).getByRole("combobox", { name: "Clase" })).toHaveAttribute("aria-disabled", "true");
    expect(within(sheet).getByText("Con instrumento, el tipo y la clase no se pueden cambiar")).toBeInTheDocument();
  });

  it("un activo manual no muestra el aviso de tipo y clase", () => {
    stubFetch(priceOk);
    const { sheet } = setup({ asset: ahorros });
    expect(within(sheet).queryByText("Con instrumento, el tipo y la clase no se pueden cambiar")).not.toBeInTheDocument();
  });

  it("editar una inversión con instrumento no muestra monto ni borrar valores", () => {
    stubFetch(priceOk);
    const { sheet } = setup({ asset: instrumentAsset });
    expect(within(sheet).getByRole("combobox", { name: "Instrumento" })).toBeDisabled();
    expect(within(sheet).queryByRole("textbox", { name: "Valor en pesos" })).not.toBeInTheDocument();
    expect(within(sheet).queryByLabelText("Fecha de valuación")).not.toBeInTheDocument();
    expect(within(sheet).getByRole("textbox", { name: "Cantidad inicial" })).toHaveValue("40");
    expect(within(sheet).getByRole("list", { name: "valuaciones" })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: /borrar valuación/ })).not.toBeInTheDocument();
  });
});
