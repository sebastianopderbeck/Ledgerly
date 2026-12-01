import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatMoney } from "../format.js";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { emulateMobile } from "../testing/viewport.js";
import { BINANCE, BONOS, bridge, classBridge, money } from "../testing/investmentFixtures.js";
import { InvestmentClassSection } from "./InvestmentClassSection.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const VIEJA = { ...BONOS, id: "a-vieja", nombre: "Vieja", clase: null };

const CLASES = [
  classBridge("bonos", ["a-bonos"]),
  classBridge("cripto", ["a-bin"], { avisos: ["aportes_sin_valor"], sinValuar: money(500_000) }),
  classBridge(null, ["a-vieja"]),
];

const TOTAL = bridge({ avisos: ["aportes_sin_valor", "valor_viejo"], sinValuar: money(500_000), hoyFecha: "2026-12-01" });

const setup = () => {
  const handlers = { onEditAsset: vi.fn(), onAddValue: vi.fn() };
  renderWithProviders(
    <InvestmentClassSection clases={CLASES} total={TOTAL} assets={[BONOS, BINANCE, VIEJA]} currency="ARS" {...handlers} />,
  );
  return handlers;
};

describe("InvestmentClassSection", () => {
  it("lista las clases en orden con el total", () => {
    setup();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1).map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("Bonos");
    expect(rows[1]).toContain("Cripto");
    expect(rows[2]).toContain("Otras");
    expect(rows[3]).toContain("Total");
    expect(rows[0]).toContain(formatMoney(1_800_000, "ARS"));
    expect(rows[0]).toContain("+20,0%");
  });

  it("los avisos van en cada clase y no se repiten en el total", () => {
    setup();
    const total = within(screen.getByRole("table")).getAllByRole("row").at(-1);
    expect(total).toBeDefined();
    expect(within(total as HTMLElement).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Último valor: 1 de diciembre")).not.toBeInTheDocument();
  });

  it("deja editar cada inversión y anotar el valor de lo aportado sin valuar", async () => {
    const { onEditAsset, onAddValue } = setup();
    await userEvent.click(screen.getByRole("button", { name: "editar Binance" }));
    expect(onEditAsset).toHaveBeenCalledWith("a-bin");
    await userEvent.click(screen.getByRole("button", { name: `+ ${formatMoney(500_000, "ARS")} sin valuar` }));
    expect(onAddValue).toHaveBeenCalledWith("a-bin");
  });

  it("en el celular muestra una tarjeta por clase", () => {
    emulateMobile();
    setup();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article").map((card) => card.getAttribute("aria-label"))).toEqual(["Bonos", "Cripto", "Otras", "Total"]);
  });
});
