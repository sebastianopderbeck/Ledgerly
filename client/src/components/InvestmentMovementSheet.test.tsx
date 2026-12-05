import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { pickerInput, typeInPicker } from "../testing/pickerField.js";
import { BINANCE, BONOS, shown } from "../testing/investmentFixtures.js";
import { InvestmentMovementSheet } from "./InvestmentMovementSheet.js";

const TODAY = "2026-12-01";
const TODAY_SHOWN = "01/12/2026";

let reply: { status: number; body: unknown };

beforeEach(() => {
  reply = { status: 201, body: BINANCE };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(reply.body), {
    status: reply.status, headers: { "Content-Type": "application/json" },
  })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setup = (assets: ManualAssetDTO[], assetId?: string) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithProviders(
    <InvestmentMovementSheet open assets={assets} assetId={assetId} today={TODAY} onClose={onClose} onSaved={onSaved} />,
  );
  return { onClose, onSaved, sheet: screen.getByRole("dialog", { name: "Anotar aporte o retiro" }) };
};

const RETIRO = { id: "m2", fecha: "2026-11-10", tipo: "retiro" as const, monto: 200000, cantidad: null };
const CON_RETIRO: ManualAssetDTO = { ...BONOS, movimientos: [...BONOS.movimientos, RETIRO] };

const respondByMethod = (responses: Record<string, [number, unknown]>) => {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    const [status, body] = responses[init?.method ?? "GET"] ?? [200, CON_RETIRO];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }));
};

const confirmDelete = async (label: string) => {
  await userEvent.click(screen.getByRole("button", { name: named(label) }));
  await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar movimiento" })).getByRole("button", { name: "Borrar" }));
};

const named = (label: string) => (name: string) => shown(name) === label;

const reopenedSheet = () => screen.findByRole("dialog", { name: "Anotar aporte o retiro" });

const postedBody = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url: String(url), method: init?.method, body: JSON.parse(String(init?.body)) as unknown };
};

describe("InvestmentMovementSheet", () => {
  it("con varias inversiones pide elegir una y usa su moneda", async () => {
    const { sheet, onClose } = setup([BONOS, BINANCE]);
    const save = within(sheet).getByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en dólares" }), "500");
    await userEvent.click(save);
    expect(postedBody()).toEqual({
      url: "/api/net-worth/assets/a-bin/movements", method: "POST", body: { fecha: TODAY, tipo: "aporte", monto: 500 },
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("anota un retiro con el valor de después", async () => {
    const { sheet } = setup([BONOS]);
    await userEvent.click(within(within(sheet).getByRole("group", { name: "tipo de movimiento" })).getByRole("button", { name: "Retiro" }));
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "100.000");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Valor de la inversión después del aporte" }), "1.700.000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(postedBody().body).toEqual({ fecha: TODAY, tipo: "retiro", monto: 100000, valor: 1700000 });
  });

  it("anota el movimiento con la fecha elegida", async () => {
    const { sheet } = setup([BONOS]);
    typeInPicker(sheet, "Fecha", "15/11/2026");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "100.000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(postedBody().body).toEqual({ fecha: "2026-11-15", tipo: "aporte", monto: 100000 });
  });

  it("muestra el error del server", async () => {
    reply = { status: 400, body: { error: "La fecha del movimiento no puede ser futura" } };
    const { sheet } = setup([BONOS]);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("La fecha del movimiento no puede ser futura");
  });

  it("lista los aportes y retiros del más nuevo al más viejo", () => {
    setup([CON_RETIRO, BINANCE], "a-bonos");
    const items = within(screen.getByRole("list", { name: "aportes y retiros" })).getAllByRole("listitem");
    expect(items.map((item) => shown(item.textContent ?? ""))).toEqual([
      expect.stringMatching(/^Retiro · \$ 200\.000,00.*2026-11-10/),
      expect.stringMatching(/^Aporte · \$ 500\.000,00.*2026-06-10/),
    ]);
  });

  it("sin inversión elegida no muestra la lista", () => {
    setup([CON_RETIRO, BINANCE]);
    expect(screen.queryByRole("list", { name: "aportes y retiros" })).not.toBeInTheDocument();
  });

  it("corrige un aporte: cambia tipo y monto y manda el PATCH", async () => {
    reply = { status: 200, body: CON_RETIRO };
    const { sheet, onClose } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    expect(within(sheet).getByText("Corregir aporte del 2026-06-10")).toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue("10/06/2026");
    expect(pickerInput(sheet, "Fecha")).toBeEnabled();
    const monto = within(sheet).getByRole("textbox", { name: "Monto en pesos" });
    expect(monto).toHaveValue("500.000");
    expect(monto).toHaveFocus();
    expect(within(sheet).queryByRole("textbox", { name: "Valor de la inversión después del aporte" })).not.toBeInTheDocument();
    await userEvent.click(within(within(sheet).getByRole("group", { name: "tipo de movimiento" })).getByRole("button", { name: "Retiro" }));
    await userEvent.clear(monto);
    await userEvent.type(monto, "600.000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(postedBody()).toEqual({
      url: "/api/net-worth/assets/a-bonos/movements/m1", method: "PATCH", body: { fecha: "2026-06-10", tipo: "retiro", monto: 600000 },
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("cancelar vuelve a anotar uno nuevo", async () => {
    const { sheet } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Cancelar" }));
    expect(within(sheet).queryByText(/Corregir aporte del/)).not.toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
    expect(within(sheet).getByRole("textbox", { name: "Monto en pesos" })).toHaveValue("");
    expect(within(sheet).getByRole("textbox", { name: "Valor de la inversión después del aporte" })).toBeInTheDocument();
  });

  it("elegir otra inversión sale de la corrección", async () => {
    const { sheet } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    expect(within(sheet).queryByText(/Corregir aporte del/)).not.toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
  });

  it("borra un movimiento después de confirmar y la hoja sigue abierta", async () => {
    reply = { status: 200, body: CON_RETIRO };
    const { onClose } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(screen.getByRole("button", { name: named("borrar aporte del 2026-06-10 de $ 500.000,00") }));
    const confirm = screen.getByRole("dialog", { name: "Borrar movimiento" });
    expect(shown(confirm.textContent ?? "")).toContain("¿Borrar el aporte del 2026-06-10 ($ 500.000,00)?");
    await userEvent.click(within(confirm).getByRole("button", { name: "Borrar" }));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("/api/net-worth/assets/a-bonos/movements/m1");
    expect(init?.method).toBe("DELETE");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("cancelar la confirmación no borra nada", async () => {
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(screen.getByRole("button", { name: named("borrar retiro del 2026-11-10 de $ 200.000,00") }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar movimiento" })).getByRole("button", { name: "Cancelar" }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("borrar el que se corrige vuelve a anotar uno nuevo", async () => {
    reply = { status: 200, body: CON_RETIRO };
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(screen.getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    await confirmDelete("borrar aporte del 2026-06-10 de $ 500.000,00");
    const sheet = await reopenedSheet();
    await waitFor(() => expect(within(sheet).queryByText(/Corregir aporte del/)).not.toBeInTheDocument());
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
  });

  it("si el borrado falla sigue la corrección", async () => {
    reply = { status: 500, body: { error: "Falló el borrado" } };
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(screen.getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    await confirmDelete("borrar aporte del 2026-06-10 de $ 500.000,00");
    const sheet = await reopenedSheet();
    expect(await within(sheet).findByText("Falló el borrado")).toBeInTheDocument();
    expect(within(sheet).getByText("Corregir aporte del 2026-06-10")).toBeInTheDocument();
  });

  it("el error de un borrado se va al elegir otra inversión", async () => {
    reply = { status: 500, body: { error: "Falló el borrado" } };
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await confirmDelete("borrar retiro del 2026-11-10 de $ 200.000,00");
    const sheet = await reopenedSheet();
    expect(await within(sheet).findByText("Falló el borrado")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    expect(within(sheet).queryByText("Falló el borrado")).not.toBeInTheDocument();
  });

  it("muestra el error del último intento y no el de uno anterior", async () => {
    respondByMethod({ POST: [500, { error: "Falló el alta" }], DELETE: [500, { error: "Falló el borrado" }] });
    const { sheet } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await within(sheet).findByText("Falló el alta")).toBeInTheDocument();
    await confirmDelete("borrar retiro del 2026-11-10 de $ 200.000,00");
    const reopened = await reopenedSheet();
    expect(await within(reopened).findByText("Falló el borrado")).toBeInTheDocument();
    expect(within(reopened).queryByText("Falló el alta")).not.toBeInTheDocument();
  });

  it("mientras se borra un movimiento no se puede borrar otro", async () => {
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await confirmDelete("borrar aporte del 2026-06-10 de $ 500.000,00");
    const sheet = await reopenedSheet();
    expect(within(sheet).getByRole("button", { name: named("borrar retiro del 2026-11-10 de $ 200.000,00") })).toBeDisabled();
    finish(new Response(JSON.stringify(CON_RETIRO), { status: 200, headers: { "Content-Type": "application/json" } }));
    await waitFor(() => expect(within(sheet).getByRole("button", { name: named("borrar retiro del 2026-11-10 de $ 200.000,00") })).toBeEnabled());
  });

  it("corregir otro movimiento mientras se borra no rehabilita los tachitos", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    setup([CON_RETIRO, BINANCE], "a-bonos");
    await confirmDelete("borrar aporte del 2026-06-10 de $ 500.000,00");
    const sheet = await reopenedSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir retiro del 2026-11-10 de $ 200.000,00") }));
    expect(within(sheet).getByRole("button", { name: named("borrar retiro del 2026-11-10 de $ 200.000,00") })).toBeDisabled();
  });

  it("si la corrección falla se ve el error, la corrección sigue y cancelar lo limpia", async () => {
    respondByMethod({ PATCH: [500, { error: "Falló la corrección" }] });
    const { sheet, onClose } = setup([CON_RETIRO, BINANCE], "a-bonos");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 500.000,00") }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await within(sheet).findByText("Falló la corrección")).toBeInTheDocument();
    expect(within(sheet).getByText("Corregir aporte del 2026-06-10")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Cancelar" }));
    expect(within(sheet).queryByText("Falló la corrección")).not.toBeInTheDocument();
  });

  it("el error del servidor se limpia al editar el monto", async () => {
    respondByMethod({ POST: [400, { error: "Vendés más de lo que tenés" }] });
    const { sheet } = setup([BONOS], "a-bonos");
    const amount = within(sheet).getByRole("textbox", { name: "Monto en pesos" });
    await userEvent.type(amount, "1000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await within(sheet).findByText("Vendés más de lo que tenés")).toBeInTheDocument();
    await userEvent.type(amount, "0");
    expect(within(sheet).queryByText("Vendés más de lo que tenés")).not.toBeInTheDocument();
  });

  it("dos aportes del mismo día se distinguen por el monto", async () => {
    const mismoDia: ManualAssetDTO = {
      ...BONOS, movimientos: [...BONOS.movimientos, { id: "m3", fecha: "2026-06-10", tipo: "aporte", monto: 100000, cantidad: null }],
    };
    const { sheet } = setup([mismoDia], "a-bonos");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 100.000,00") }));
    expect(within(sheet).getByRole("textbox", { name: "Monto en pesos" })).toHaveValue("100.000");
    expect(within(sheet).getByRole("button", { name: named("borrar aporte del 2026-06-10 de $ 500.000,00") })).toBeInTheDocument();
  });
});

describe("InvestmentMovementSheet con instrumento", () => {
  const GGAL: ManualAssetDTO = {
    id: "a-ggal", nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones",
    valuaciones: [{ fecha: "2026-06-10", monto: 3000 }],
    movimientos: [{ id: "m1", fecha: "2026-06-10", tipo: "aporte", monto: 5000, cantidad: 5 }],
    instrumento: { ticker: "GGAL", fuente: "acciones", desde: "2026-06-10", cantidadInicial: 10, ultimoPrecio: null, pendiente: false },
  };

  let price: () => Response;

  beforeEach(() => {
    price = () => new Response(JSON.stringify({ fecha: "2026-12-01", precio: 4625, unidad: 1 }), { status: 200 });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("/price")
      ? price()
      : new Response(JSON.stringify(GGAL), { status: 200 }))));
  });

  const postCalls = () => vi.mocked(fetch).mock.calls.filter(([url]) => !String(url).includes("/price"));

  it("un aporte pide cantidad y no valor, y guarda la cantidad propuesta", async () => {
    const { sheet, onSaved } = setup([GGAL], "a-ggal");
    expect(within(sheet).queryByRole("textbox", { name: "Valor de la inversión después del aporte" })).not.toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "500.000");
    expect(await within(sheet).findByDisplayValue("108")).toBeInTheDocument();
    expect(within(sheet).getByRole("textbox", { name: "Cantidad" })).toHaveValue("108");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    const [url, init] = postCalls()[0];
    expect(String(url)).toBe("/api/net-worth/assets/a-ggal/movements");
    expect(JSON.parse(String(init?.body))).toEqual({ fecha: TODAY, tipo: "aporte", monto: 500000, cantidad: 108 });
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(GGAL));
  });

  it("un retiro muestra la tenencia a esa fecha", async () => {
    const { sheet } = setup([GGAL], "a-ggal");
    await userEvent.click(within(within(sheet).getByRole("group", { name: "tipo de movimiento" })).getByRole("button", { name: "Retiro" }));
    expect(await within(sheet).findByText(/Tenías 15 acciones/)).toBeInTheDocument();
  });

  it("sin precio no deja guardar aunque se escriba la cantidad", async () => {
    price = () => new Response(JSON.stringify({ error: "Ese instrumento no tiene precios para esa fecha" }), { status: 404 });
    const { sheet } = setup([GGAL], "a-ggal");
    expect(await within(sheet).findByText("Ese instrumento no tiene precios para esa fecha")).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1000");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "3");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("con la fuente caída se guarda la cantidad escrita a mano", async () => {
    price = () => new Response(JSON.stringify({ error: "La fuente de precios no responde" }), { status: 503 });
    const { sheet } = setup([GGAL], "a-ggal");
    expect(await within(sheet).findByText("La fuente de precios no responde")).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1000");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "3");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeEnabled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    const [, init] = postCalls()[0];
    expect(JSON.parse(String(init?.body))).toEqual({ fecha: TODAY, tipo: "aporte", monto: 1000, cantidad: 3 });
  });

  it("con el precio cargando se guarda la cantidad escrita a mano", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => (String(url).includes("/price")
      ? new Promise<Response>(() => undefined)
      : Promise.resolve(new Response(JSON.stringify(GGAL), { status: 200 })))));
    const { sheet } = setup([GGAL], "a-ggal");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1000");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Cantidad" }), "3");
    expect(within(sheet).getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("al corregir un aporte precarga la cantidad y no pide valor", async () => {
    const { sheet } = setup([GGAL], "a-ggal");
    await userEvent.click(within(sheet).getByRole("button", { name: named("corregir aporte del 2026-06-10 de $ 5.000,00") }));
    expect(within(sheet).getByRole("textbox", { name: "Cantidad" })).toHaveValue("5");
    expect(within(sheet).queryByRole("textbox", { name: "Valor de la inversión después del aporte" })).not.toBeInTheDocument();
  });
});
