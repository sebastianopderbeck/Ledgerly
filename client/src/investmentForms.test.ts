import { describe, it, expect } from "vitest";
import { BINANCE, BONOS, shown } from "./testing/investmentFixtures.js";
import {
  correctionDraft, correctionTitle, deleteValuationMessage, formAfterDeletion, investmentOptions, movementDraftFrom, movementRequest,
  valuationRows, valueDraftFrom, valueRequest, type MovementDraft,
} from "./investmentForms.js";

const TODAY = "2026-12-01";

const movement = (overrides: Partial<MovementDraft> = {}): MovementDraft => ({
  assetId: "a", tipo: "aporte", fecha: "2026-11-30", monto: "500.000", valor: "", ...overrides,
});

describe("investmentOptions", () => {
  it("muestra nombre, clase y moneda", () => {
    expect(investmentOptions([BONOS, BINANCE])).toEqual([
      { id: "a-bonos", label: "Bonos · Bonos · ARS" },
      { id: "a-bin", label: "Binance · Cripto · USD" },
    ]);
  });
});

describe("movementDraftFrom", () => {
  it("preelige la inversión pedida o la única que hay", () => {
    expect(movementDraftFrom([BONOS, BINANCE], TODAY).assetId).toBe("");
    expect(movementDraftFrom([BONOS, BINANCE], TODAY, "a-bin").assetId).toBe("a-bin");
    expect(movementDraftFrom([BONOS], TODAY)).toEqual({ assetId: "a-bonos", tipo: "aporte", fecha: TODAY, monto: "", valor: "" });
  });
});

describe("movementRequest", () => {
  it("arma el movimiento con el monto en formato argentino", () => {
    expect(movementRequest(movement(), TODAY)).toEqual({ id: "a", body: { fecha: "2026-11-30", tipo: "aporte", monto: 500000 } });
  });

  it("con valor también manda la valuación", () => {
    expect(movementRequest(movement({ valor: "1.800.000" }), TODAY)?.body).toEqual({
      fecha: "2026-11-30", tipo: "aporte", monto: 500000, valor: 1800000,
    });
  });

  it.each([
    ["sin inversión", movement({ assetId: "" })],
    ["monto vacío", movement({ monto: "" })],
    ["monto en cero", movement({ monto: "0" })],
    ["fecha futura", movement({ fecha: "2026-12-02" })],
    ["valor inválido", movement({ valor: "abc" })],
  ])("con %s no hay pedido", (_caso, draft) => {
    expect(movementRequest(draft, TODAY)).toBeNull();
  });
});

describe("valueDraftFrom y valueRequest", () => {
  it("precarga el último valor de la inversión elegida", () => {
    expect(valueDraftFrom([BONOS, BINANCE], TODAY, "a-bonos")).toEqual({ assetId: "a-bonos", fecha: TODAY, valor: "1.800.000" });
    expect(valueDraftFrom([BONOS, BINANCE], TODAY)).toEqual({ assetId: "", fecha: TODAY, valor: "" });
  });

  it("arma la valuación", () => {
    expect(valueRequest({ assetId: "a-bonos", fecha: TODAY, valor: "1.900.000" }, TODAY)).toEqual({
      id: "a-bonos", body: { valuacion: { fecha: TODAY, monto: 1900000 } },
    });
    expect(valueRequest({ assetId: "", fecha: TODAY, valor: "1" }, TODAY)).toBeNull();
    expect(valueRequest({ assetId: "a-bonos", fecha: TODAY, valor: "" }, TODAY)).toBeNull();
  });
});

describe("valuationRows", () => {
  it("lista los valores de la inversión del más nuevo al más viejo", () => {
    expect(valuationRows([BONOS, BINANCE], "a-bonos")).toEqual([
      { fecha: "2026-11-30", monto: 1800000, borrable: true },
      { fecha: "2026-01-01", monto: 1000000, borrable: true },
    ]);
  });

  it("no deja borrar la única valuación", () => {
    const unica = { ...BONOS, valuaciones: [{ fecha: "2026-01-01", monto: 1000000 }] };
    expect(valuationRows([unica], "a-bonos")).toEqual([{ fecha: "2026-01-01", monto: 1000000, borrable: false }]);
  });

  it("sin inversión elegida no hay filas", () => {
    expect(valuationRows([BONOS], "")).toEqual([]);
  });
});

describe("correctionDraft", () => {
  it("carga la fecha y el monto del valor a corregir", () => {
    expect(correctionDraft("a-bonos", { fecha: "2026-01-01", monto: 1000000 })).toEqual({
      assetId: "a-bonos", fecha: "2026-01-01", valor: "1.000.000",
    });
  });
});

describe("textos de la corrección y el borrado", () => {
  it("nombra la fecha y el monto", () => {
    expect(correctionTitle("2026-01-01")).toBe("Corregir valor del 2026-01-01");
    expect(shown(deleteValuationMessage({ fecha: "2026-11-30", monto: 1800000 }, "ARS")))
      .toBe("¿Borrar el valor del 2026-11-30 ($ 1.800.000,00)?");
  });
});

describe("formAfterDeletion", () => {
  const BORRADA = { fecha: "2026-11-30", monto: 1800000 };

  it("si se borra el valor que se corrige vuelve a uno nuevo sin el monto borrado", () => {
    const form = { draft: { assetId: "a-bonos", fecha: "2026-11-30", valor: "1.900.000" }, corrigiendo: "2026-11-30" };
    expect(formAfterDeletion(form, [BONOS], TODAY, BORRADA)).toEqual({
      draft: { assetId: "a-bonos", fecha: TODAY, valor: "1.000.000" }, corrigiendo: null,
    });
  });

  it("si el valor precargado era el borrado lo cambia por el último que queda", () => {
    const form = { draft: { assetId: "a-bonos", fecha: "2026-11-15", valor: "1.800.000" }, corrigiendo: null };
    expect(formAfterDeletion(form, [BONOS], TODAY, BORRADA)).toEqual({
      draft: { assetId: "a-bonos", fecha: "2026-11-15", valor: "1.000.000" }, corrigiendo: null,
    });
  });

  it("no toca lo que escribiste ni otra corrección", () => {
    const escrito = { draft: { assetId: "a-bonos", fecha: TODAY, valor: "2.000.000" }, corrigiendo: null };
    const otra = { draft: { assetId: "a-bonos", fecha: "2026-01-01", valor: "1.800.000" }, corrigiendo: "2026-01-01" };
    expect(formAfterDeletion(escrito, [BONOS], TODAY, BORRADA)).toBe(escrito);
    expect(formAfterDeletion(otra, [BONOS], TODAY, BORRADA)).toBe(otra);
  });
});
