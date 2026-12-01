import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { BINANCE, BONOS } from "../testing/investmentFixtures.js";
import { InvestmentValueSheet } from "./InvestmentValueSheet.js";

const TODAY = "2026-12-01";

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
});
