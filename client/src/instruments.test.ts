import { describe, it, expect } from "vitest";
import type { InstrumentAsset, ManualAssetDTO } from "@ledgerly/shared";
import { formatMoney } from "./format.js";
import {
  alertAction, instrumentOf, formatQuantity, holdingHint, holdingLabel, manualValueAssets, parseQuantityInput, proposedQuantity, quantityInput, quantityValue,
  quoteHint, showsBondPaymentsNote, unitLabel,
} from "./instruments.js";

const manual: ManualAssetDTO = {
  id: "m", nombre: "Ahorros", tipo: "ahorro", moneda: "ARS", clase: null, movimientos: [], valuaciones: [], instrumento: null,
};

const instrumentAsset = (overrides: Partial<InstrumentAsset["instrumento"]> = {}, clase: ManualAssetDTO["clase"] = "acciones"): InstrumentAsset => ({
  id: "i", nombre: "Galicia", tipo: "inversion", moneda: "ARS", clase, valuaciones: [], movimientos: [],
  instrumento: {
    ticker: "GGAL", fuente: "acciones", cantidadInicial: 108, desde: "2026-01-01",
    ultimoPrecio: { fecha: "2026-12-03", precio: 4625 }, pendiente: false, ...overrides,
  },
});

describe("proposedQuantity", () => {
  it("redondea hacia abajo según la fuente", () => {
    expect(proposedQuantity(1000, { fecha: "2026-12-03", precio: 50.19, unidad: 100 }, "bonos")).toBe(1992);
    expect(proposedQuantity(500_000, { fecha: "2026-12-03", precio: 4625, unidad: 1 }, "acciones")).toBe(108);
    expect(proposedQuantity(100, { fecha: "2026-12-03", precio: 49_610, unidad: 1 }, "cripto")).toBe(0.00201572);
    expect(proposedQuantity(29, { fecha: "2026-12-03", precio: 100, unidad: 1 }, "cripto")).toBe(0.29);
  });

  it("es null si falta el monto o la cotización, o si no alcanza para una unidad", () => {
    expect(proposedQuantity(1000, undefined, "bonos")).toBeNull();
    expect(proposedQuantity(null, { fecha: "2026-12-03", precio: 4625, unidad: 1 }, "acciones")).toBeNull();
    expect(proposedQuantity(10, { fecha: "2026-12-03", precio: 4625, unidad: 1 }, "acciones")).toBeNull();
  });
});

describe("cantidad editada", () => {
  it("pisa la propuesta", () => {
    expect(quantityValue(true, "0,5", 3, "cripto")).toBe(0.5);
    expect(quantityValue(false, "", 3, "acciones")).toBe(3);
    expect(quantityValue(true, "", 3, "acciones")).toBeNull();
    expect(quantityValue(false, "", null, "acciones")).toBeNull();
    expect(quantityValue(true, "0.005", null, "cripto")).toBe(0.005);
  });

  it("quantityInput muestra el texto tipeado o la propuesta formateada", () => {
    expect(quantityInput(true, "12", 3, "acciones")).toBe("12");
    expect(quantityInput(false, "", 1992, "bonos")).toBe(formatQuantity(1992, "bonos"));
    expect(quantityInput(false, "", null, "bonos")).toBe("");
  });
});

describe("parseQuantityInput", () => {
  it("en cripto un punto solo es el separador decimal", () => {
    expect(parseQuantityInput("0.005", "cripto")).toBe(0.005);
    expect(parseQuantityInput("0,005", "cripto")).toBe(0.005);
    expect(parseQuantityInput("1.234,5", "cripto")).toBe(1234.5);
  });

  it("en el resto el punto sigue siendo de miles", () => {
    expect(parseQuantityInput("1.500", "acciones")).toBe(1500);
    expect(parseQuantityInput("12.000", "bonos")).toBe(12000);
  });
});

describe("formatQuantity", () => {
  it("usa 0 decimales salvo en cripto, que usa hasta 8", () => {
    expect(formatQuantity(1992.4, "bonos")).toBe("1.992");
    expect(formatQuantity(0.00201572, "cripto")).toBe("0,00201572");
  });
});

describe("quoteHint", () => {
  it("muestra unidad y fecha del cierre", () => {
    expect(quoteHint({ fecha: "2026-12-03", precio: 50.19, unidad: 100 }, "USD")).toBe(
      `≈ ${formatMoney(50.19, "USD")} c/100 (cierre del 03/12)`,
    );
    expect(quoteHint({ fecha: "2026-12-03", precio: 4625, unidad: 1 }, "ARS")).toBe(
      `≈ ${formatMoney(4625, "ARS")} c/u (cierre del 03/12)`,
    );
  });
});

describe("holdingLabel", () => {
  it("muestra tenencia y último precio", () => {
    expect(holdingLabel(instrumentAsset(), "2026-12-04")).toBe(`108 GGAL · ${formatMoney(4625, "ARS")} al 03/12`);
  });

  it("agrega c/100 en bonos y omite el precio si no hay", () => {
    const bono = instrumentAsset({ ticker: "AL30", fuente: "bonos", ultimoPrecio: { fecha: "2026-12-03", precio: 50.19 } }, "bonos");
    expect(holdingLabel(bono, "2026-12-04")).toBe(`108 AL30 · ${formatMoney(50.19, "ARS")} c/100 al 03/12`);
    expect(holdingLabel(instrumentAsset({ ultimoPrecio: null }), "2026-12-04")).toBe("108 GGAL");
  });
});

describe("unitLabel y holdingHint", () => {
  it("nombra la unidad por fuente", () => {
    expect(unitLabel("bonos", "AL30")).toBe("nominales");
    expect(unitLabel("acciones", "GGAL")).toBe("acciones");
    expect(unitLabel("cedears", "AAPL")).toBe("CEDEARs");
    expect(unitLabel("cripto", "BTC")).toBe("BTC");
  });

  it("holdingHint dice cuánto tenía a la fecha", () => {
    expect(holdingHint(instrumentAsset(), "2026-12-04")).toBe("Tenías 108 acciones");
  });
});

describe("manualValueAssets y showsBondPaymentsNote", () => {
  it("manualValueAssets saca las de instrumento", () => {
    expect(manualValueAssets([manual, instrumentAsset()])).toEqual([manual]);
  });

  it("la nota de pagos aparece solo con un bono con instrumento", () => {
    const bono = instrumentAsset({ ticker: "AL30", fuente: "bonos" }, "bonos");
    expect(showsBondPaymentsNote("bonos", [manual, bono])).toBe(true);
    expect(showsBondPaymentsNote("bonos", [manual])).toBe(false);
    expect(showsBondPaymentsNote("acciones", [bono])).toBe(false);
    expect(showsBondPaymentsNote(null, [bono])).toBe(false);
  });
});

describe("alertAction", () => {
  it("una inversión con instrumento se edita y una manual pide valor", () => {
    expect(alertAction([manual, instrumentAsset()], "i")).toBe("edit");
    expect(alertAction([manual, instrumentAsset()], "m")).toBe("value");
    expect(alertAction([manual], "inexistente")).toBe("value");
  });
});

describe("instrumentOf", () => {
  it("toma el ticker y la fuente del activo", () => {
    expect(instrumentOf(instrumentAsset())).toEqual({ ticker: "GGAL", fuente: "acciones" });
  });
});
