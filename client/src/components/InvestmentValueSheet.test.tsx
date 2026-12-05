import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { pickerInput } from "../testing/pickerField.js";
import { BINANCE, BONOS, shown } from "../testing/investmentFixtures.js";
import { InvestmentValueSheet } from "./InvestmentValueSheet.js";

const TODAY = "2026-12-01";
const TODAY_SHOWN = "01/12/2026";

const respond = (status: number, body: unknown) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  })));
};

const respondByMethod = (responses: Record<string, [number, unknown]>) => {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    const [status, body] = responses[init?.method ?? "GET"] ?? [200, BONOS];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }));
};

const confirmDelete = async (fecha: string) => {
  await userEvent.click(screen.getByRole("button", { name: `borrar valor del ${fecha}` }));
  await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(BONOS), {
    status: 200, headers: { "Content-Type": "application/json" },
  })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("InvestmentValueSheet", () => {
  it("precarga el último valor y guarda la valuación de hoy", async () => {
    const onClose = vi.fn();
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    const value = within(sheet).getByRole("textbox", { name: "Valor en pesos" });
    expect(value).toHaveValue("1.800.000");
    await userEvent.clear(value);
    await userEvent.type(value, "1.900.000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("/api/net-worth/assets/a-bonos");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ valuacion: { fecha: TODAY, monto: 1900000 } });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("al elegir otra inversión cambia la moneda y el valor precargado", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} today={TODAY} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    expect(within(sheet).getByRole("textbox", { name: "Valor en dólares" })).toHaveValue("3.000");
  });

  it("lista los valores anotados del más nuevo al más viejo", () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    const items = within(screen.getByRole("list", { name: "valores anotados" })).getAllByRole("listitem");
    expect(items.map((item) => shown(item.textContent ?? ""))).toEqual([
      expect.stringContaining("2026-11-30 · $ 1.800.000,00"),
      expect.stringContaining("2026-01-01 · $ 1.000.000,00"),
    ]);
  });

  it("sin inversión elegida no muestra la lista", () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} today={TODAY} onClose={vi.fn()} />);
    expect(screen.queryByRole("list", { name: "valores anotados" })).not.toBeInTheDocument();
  });

  it("corrige un valor anotado con su misma fecha", async () => {
    const onClose = vi.fn();
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
    expect(within(sheet).getByText("Corregir valor del 2026-01-01")).toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue("01/01/2026");
    expect(pickerInput(sheet, "Fecha")).toBeDisabled();
    const value = within(sheet).getByRole("textbox", { name: "Valor en pesos" });
    expect(value).toHaveValue("1.000.000");
    await userEvent.clear(value);
    await userEvent.type(value, "1.100.000");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("/api/net-worth/assets/a-bonos");
    expect(JSON.parse(String(init?.body))).toEqual({ valuacion: { fecha: "2026-01-01", monto: 1100000 } });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("cancelar vuelve a anotar un valor nuevo", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Cancelar" }));
    expect(within(sheet).queryByText("Corregir valor del 2026-01-01")).not.toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
    expect(pickerInput(sheet, "Fecha")).toBeEnabled();
    expect(within(sheet).getByRole("textbox", { name: "Valor en pesos" })).toHaveValue("1.800.000");
  });

  it("elegir otra inversión sale de la corrección", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    expect(within(sheet).queryByText(/Corregir valor del/)).not.toBeInTheDocument();
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
    expect(pickerInput(sheet, "Fecha")).toBeEnabled();
  });

  it("borra un valor después de confirmar y la hoja sigue abierta", async () => {
    const onClose = vi.fn();
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
    const confirm = screen.getByRole("dialog", { name: "Borrar valor" });
    expect(shown(confirm.textContent ?? "")).toContain("¿Borrar el valor del 2026-01-01 ($ 1.000.000,00)?");
    await userEvent.click(within(confirm).getByRole("button", { name: "Borrar" }));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("/api/net-worth/assets/a-bonos/valuations/2026-01-01");
    expect(init?.method).toBe("DELETE");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("cancelar la confirmación no borra nada", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Cancelar" }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("muestra el error si el server no deja borrar", async () => {
    respond(409, { error: "No se puede borrar la única valuación: borrá el activo" });
    const onClose = vi.fn();
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    expect(await within(sheet).findByText("No se puede borrar la única valuación: borrá el activo")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("con un solo valor no hay tachito pero sí lápiz", () => {
    const unica = { ...BONOS, valuaciones: [{ fecha: "2026-01-01", monto: 1000000 }] };
    renderWithProviders(<InvestmentValueSheet open assets={[unica]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "borrar valor del 2026-01-01" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "corregir valor del 2026-01-01" })).toBeInTheDocument();
  });

  it("borrar el valor que se corrige vuelve a anotar uno nuevo", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "corregir valor del 2026-01-01" }));
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    await waitFor(() => expect(within(sheet).queryByText(/Corregir valor del/)).not.toBeInTheDocument());
    expect(pickerInput(sheet, "Fecha")).toHaveValue(TODAY_SHOWN);
    expect(pickerInput(sheet, "Fecha")).toBeEnabled();
  });

  it("borrar el último valor saca su monto del valor precargado", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-11-30" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    await waitFor(() => expect(within(sheet).getByRole("textbox", { name: "Valor en pesos" })).toHaveValue("1.000.000"));
  });

  it("si el borrado falla sigue la corrección", async () => {
    respond(500, { error: "Falló el borrado" });
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "corregir valor del 2026-01-01" }));
    await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    expect(await within(sheet).findByText("Falló el borrado")).toBeInTheDocument();
    expect(within(sheet).getByText("Corregir valor del 2026-01-01")).toBeInTheDocument();
  });

  it("el lápiz lleva el foco al valor", async () => {
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
    expect(within(sheet).getByRole("textbox", { name: "Valor en pesos" })).toHaveFocus();
  });

  it("el error de un borrado se va al elegir otra inversión", async () => {
    respond(500, { error: "Falló el borrado" });
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await confirmDelete("2026-01-01");
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    expect(await within(sheet).findByText("Falló el borrado")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
    expect(within(sheet).queryByText("Falló el borrado")).not.toBeInTheDocument();
  });

  it("muestra el error del último intento y no el de uno anterior", async () => {
    respondByMethod({ PATCH: [500, { error: "Falló el guardado" }], DELETE: [500, { error: "Falló el borrado" }] });
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Falló el guardado")).toBeInTheDocument();
    await confirmDelete("2026-01-01");
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    expect(await within(sheet).findByText("Falló el borrado")).toBeInTheDocument();
    expect(within(sheet).queryByText("Falló el guardado")).not.toBeInTheDocument();
  });

  it("mientras se borra un valor no se puede borrar otro", async () => {
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await confirmDelete("2026-01-01");
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    expect(within(sheet).getByRole("button", { name: "borrar valor del 2026-11-30" })).toBeDisabled();
    finish(new Response(JSON.stringify(BONOS), { status: 200, headers: { "Content-Type": "application/json" } }));
    await waitFor(() => expect(within(sheet).getByRole("button", { name: "borrar valor del 2026-11-30" })).toBeEnabled());
  });

  it("corregir otro valor mientras se borra no rehabilita los tachitos", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
    await confirmDelete("2026-01-01");
    const sheet = await screen.findByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-11-30" }));
    expect(within(sheet).getByRole("button", { name: "borrar valor del 2026-11-30" })).toBeDisabled();
  });

  it("no lista inversiones con instrumento", async () => {
    const GGAL = {
      ...BINANCE, id: "a-ggal", nombre: "GGAL", clase: "acciones" as const, moneda: "ARS" as const,
      instrumento: { ticker: "GGAL", fuente: "acciones" as const, desde: "2026-06-10", cantidadInicial: 10, ultimoPrecio: null, pendiente: false },
    };
    renderWithProviders(<InvestmentValueSheet open assets={[BONOS, GGAL]} today={TODAY} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
    await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
    expect(await screen.findByRole("option", { name: "Bonos · Bonos · ARS" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /GGAL/ })).not.toBeInTheDocument();
  });
});
