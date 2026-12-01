import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { BINANCE, BONOS } from "../testing/investmentFixtures.js";
import { InvestmentMovementSheet } from "./InvestmentMovementSheet.js";

const TODAY = "2026-12-01";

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
  renderWithProviders(<InvestmentMovementSheet open assets={assets} assetId={assetId} today={TODAY} onClose={onClose} />);
  return { onClose, sheet: screen.getByRole("dialog", { name: "Anotar aporte" }) };
};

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

  it("muestra el error del server", async () => {
    reply = { status: 400, body: { error: "La fecha del movimiento no puede ser futura" } };
    const { sheet } = setup([BONOS]);
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "1");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("La fecha del movimiento no puede ser futura");
  });
});
