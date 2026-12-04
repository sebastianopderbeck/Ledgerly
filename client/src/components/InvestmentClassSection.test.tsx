import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { InvestmentClassBridge, ManualAssetDTO } from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { emulateMobile } from "../testing/viewport.js";
import { BINANCE, BONOS, bridge, classBridge, money, shown } from "../testing/investmentFixtures.js";
import { InvestmentClassSection } from "./InvestmentClassSection.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const VIEJA = { ...BONOS, id: "a-vieja", nombre: "Vieja", clase: null };

const LEMON = { ...BINANCE, id: "a-lemon", nombre: "Lemon" };

const CLASES = [
  classBridge("bonos", ["a-bonos"]),
  classBridge("cripto", ["a-bin"], { avisos: ["aportes_sin_valor"], sinValuar: money(500_000) }, [
    { aviso: "aportes_sin_valor", activoId: "a-bin", hoyFecha: "2026-11-30", sinValuar: money(500_000) },
  ]),
  classBridge(null, ["a-vieja"]),
];

const TOTAL = bridge({ avisos: ["aportes_sin_valor", "valor_viejo"], sinValuar: money(500_000), hoyFecha: "2026-12-01" });

const setup = () => {
  const handlers = { onEditAsset: vi.fn(), onAddValue: vi.fn() };
  renderWithProviders(
    <InvestmentClassSection clases={CLASES} total={TOTAL} assets={[BONOS, BINANCE, VIEJA]} currency="ARS" desde="2026-01-01" today="2026-12-03" {...handlers} />,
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

  it("muestra desde qué fecha cuenta el inicio", () => {
    setup();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("al 1 de enero");
  });

  it("en una clase con varias inversiones el aviso nombra y abre la que lo causa", async () => {
    const onAddValue = vi.fn();
    const cripto = classBridge("cripto", ["a-bin", "a-lemon"], {}, [
      { aviso: "valor_viejo", activoId: "a-lemon", hoyFecha: "2026-10-15", sinValuar: money(0) },
    ]);
    renderWithProviders(
      <InvestmentClassSection clases={[cripto]} total={bridge()} assets={[BINANCE, LEMON]} currency="ARS" desde="2026-01-01" today="2026-12-03" onEditAsset={vi.fn()} onAddValue={onAddValue} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Lemon: último valor 15 de octubre" }));
    expect(onAddValue).toHaveBeenCalledWith("a-lemon");
  });

  it("en el celular muestra una tarjeta por clase", () => {
    emulateMobile();
    setup();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article").map((card) => card.getAttribute("aria-label"))).toEqual(["Bonos", "Cripto", "Otras", "Total"]);
  });

  describe("con instrumento", () => {
    const GGAL: ManualAssetDTO = {
      ...BONOS, id: "a-ggal", nombre: "GGAL", clase: "acciones", movimientos: [],
      instrumento: {
        ticker: "GGAL", fuente: "acciones", desde: "2026-06-10", cantidadInicial: 108,
        ultimoPrecio: { fecha: "2026-12-03", precio: 4625 }, pendiente: false,
      },
    };
    const AL30: ManualAssetDTO = {
      ...GGAL, id: "a-al30", nombre: "AL30", clase: "bonos",
      instrumento: { ...GGAL.instrumento!, ticker: "AL30", fuente: "bonos", cantidadInicial: 50, ultimoPrecio: null },
    };

    const renderInstruments = (clases: InvestmentClassBridge[], assets: ManualAssetDTO[]) => {
      const handlers = { onEditAsset: vi.fn(), onAddValue: vi.fn() };
      renderWithProviders(
        <InvestmentClassSection clases={clases} total={bridge()} assets={assets} currency="ARS" desde="2026-01-01" today="2026-12-03" {...handlers} />,
      );
      return handlers;
    };

    it("muestra tenencia y precio, y la nota de bonos", () => {
      renderInstruments([classBridge("acciones", ["a-ggal"]), classBridge("bonos", ["a-al30"])], [GGAL, AL30]);
      const rows = within(screen.getByRole("table")).getAllByRole("row");
      expect(shown(rows[1].textContent ?? "")).toContain(`108 GGAL · ${shown(formatMoney(4625, "ARS"))} al 03/12`);
      expect(rows[1]).not.toHaveTextContent("todavía no se descuentan");
      expect(rows[2]).toHaveTextContent("Los pagos de renta y amortización todavía no se descuentan: el día de pago el valor baja");
    });

    it("el chip de un aviso de instrumento abre el editor", async () => {
      const alerta = { aviso: "precio_pendiente" as const, activoId: "a-ggal", hoyFecha: "2026-12-03", sinValuar: money(0) };
      const { onEditAsset, onAddValue } = renderInstruments([classBridge("acciones", ["a-ggal"], {}, [alerta])], [GGAL]);
      await userEvent.click(screen.getByRole("button", { name: "Falta actualizar el precio; el último cambio todavía no está en el valor" }));
      expect(onEditAsset).toHaveBeenCalledWith("a-ggal");
      expect(onAddValue).not.toHaveBeenCalled();
    });
  });
});
