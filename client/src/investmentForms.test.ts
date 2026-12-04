import { describe, it, expect } from "vitest";
import type { InstrumentAsset, ManualAssetDTO } from "@ledgerly/shared";
import { BINANCE, BONOS, shown } from "./testing/investmentFixtures.js";
import {
  correctionDraft, correctionTitle, deleteMovementMessage, deleteValuationMessage, formAfterDeletion, investmentOptions, editMovementQuantity, movementDraftWithQuantityReset, movementPriceQuery, valueOptions, instrumentAssetOf, movementQuantityHint,
  movementCorrectionDraft, movementCorrectionTitle, movementDraftFrom, movementFormAfterDeletion, movementRequest, movementRows, movementTypeName,
  movementUpdateRequest, valuationRows, valueDraftFrom, valueRequest, type MovementDraft,
} from "./investmentForms.js";

const TODAY = "2026-12-01";

interface LabeledRow {
  label: string;
  correctLabel: string;
  deleteLabel: string;
}

const legible = <Row extends LabeledRow>(row: Row): Row => ({
  ...row, label: shown(row.label), correctLabel: shown(row.correctLabel), deleteLabel: shown(row.deleteLabel),
});

const movement = (overrides: Partial<MovementDraft> = {}): MovementDraft => ({
  assetId: "a", tipo: "aporte", fecha: "2026-11-30", monto: "500.000", valor: "", cantidad: "", cantidadEditada: false, ...overrides,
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
    expect(movementDraftFrom([BONOS], TODAY)).toEqual({
      assetId: "a-bonos", tipo: "aporte", fecha: TODAY, monto: "", valor: "", cantidad: "", cantidadEditada: false,
    });
  });
});

describe("movementRequest", () => {
  it("arma el movimiento con el monto en formato argentino", () => {
    expect(movementRequest(movement(), TODAY, [], null)).toEqual({ id: "a", body: { fecha: "2026-11-30", tipo: "aporte", monto: 500000 } });
  });

  it("con valor también manda la valuación", () => {
    expect(movementRequest(movement({ valor: "1.800.000" }), TODAY, [], null)?.body).toEqual({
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
    expect(movementRequest(draft, TODAY, [], null)).toBeNull();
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
    expect(valuationRows([BONOS, BINANCE], "a-bonos").map(legible)).toEqual([
      {
        fecha: "2026-11-30", monto: 1800000, borrable: true, label: "2026-11-30 · $ 1.800.000,00",
        correctLabel: "corregir valor del 2026-11-30", deleteLabel: "borrar valor del 2026-11-30",
      },
      {
        fecha: "2026-01-01", monto: 1000000, borrable: true, label: "2026-01-01 · $ 1.000.000,00",
        correctLabel: "corregir valor del 2026-01-01", deleteLabel: "borrar valor del 2026-01-01",
      },
    ]);
  });

  it("no deja borrar la única valuación", () => {
    const unica = { ...BONOS, valuaciones: [{ fecha: "2026-01-01", monto: 1000000 }] };
    expect(valuationRows([unica], "a-bonos").map(({ borrable }) => borrable)).toEqual([false]);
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

const RETIRO = { id: "m2", fecha: "2026-11-10", tipo: "retiro" as const, monto: 200000, cantidad: null };
const CON_RETIRO = { ...BONOS, movimientos: [...BONOS.movimientos, RETIRO] };
const APORTE = BONOS.movimientos[0];

describe("movementRows", () => {
  it("lista los aportes y retiros del más nuevo al más viejo", () => {
    expect(movementRows([CON_RETIRO, BINANCE], "a-bonos").map(legible)).toEqual([
      {
        ...RETIRO, label: "Retiro · $ 200.000,00", detalle: "2026-11-10",
        correctLabel: "corregir retiro del 2026-11-10 de $ 200.000,00", deleteLabel: "borrar retiro del 2026-11-10 de $ 200.000,00",
      },
      {
        ...APORTE, label: "Aporte · $ 500.000,00", detalle: "2026-06-10",
        correctLabel: "corregir aporte del 2026-06-10 de $ 500.000,00", deleteLabel: "borrar aporte del 2026-06-10 de $ 500.000,00",
      },
    ]);
    expect(movementRows([CON_RETIRO], "")).toEqual([]);
  });
});

describe("movementTypeName", () => {
  it("nombra el tipo en minúscula para las frases", () => {
    expect(movementTypeName("aporte")).toBe("aporte");
    expect(movementTypeName("retiro")).toBe("retiro");
  });
});

describe("corrección de un movimiento", () => {
  it("carga el movimiento en el borrador sin valor después", () => {
    expect(movementCorrectionDraft("a-bonos", APORTE, [BONOS])).toEqual({
      assetId: "a-bonos", tipo: "aporte", fecha: "2026-06-10", monto: "500.000", valor: "", cantidad: "", cantidadEditada: false,
    });
  });

  it("nombra el tipo, la fecha y el monto", () => {
    expect(movementCorrectionTitle(APORTE)).toBe("Corregir aporte del 2026-06-10");
    expect(movementCorrectionTitle(RETIRO)).toBe("Corregir retiro del 2026-11-10");
    expect(shown(deleteMovementMessage(RETIRO, "ARS"))).toBe("¿Borrar el retiro del 2026-11-10 ($ 200.000,00)?");
  });

  it("arma el pedido de corrección sin valor", () => {
    expect(movementUpdateRequest(movement({ assetId: "a-bonos", valor: "1.000" }), TODAY, "m1", [BONOS], null)).toEqual({
      id: "a-bonos", movementId: "m1", body: { fecha: "2026-11-30", tipo: "aporte", monto: 500000 },
    });
    expect(movementUpdateRequest(movement({ monto: "" }), TODAY, "m1", [BONOS], null)).toBeNull();
    expect(movementUpdateRequest(movement({ fecha: "2026-12-02" }), TODAY, "m1", [BONOS], null)).toBeNull();
  });
});

describe("movementFormAfterDeletion", () => {
  it("si se borra el que se corrige vuelve a uno nuevo", () => {
    const form = { draft: movementCorrectionDraft("a-bonos", APORTE, [BONOS]), corrigiendo: APORTE };
    expect(movementFormAfterDeletion(form, [CON_RETIRO], TODAY, APORTE)).toEqual({
      draft: { assetId: "a-bonos", tipo: "aporte", fecha: TODAY, monto: "", valor: "", cantidad: "", cantidadEditada: false }, corrigiendo: null,
    });
  });

  it("si se borra otro no cambia nada", () => {
    const form = { draft: movementCorrectionDraft("a-bonos", APORTE, [BONOS]), corrigiendo: APORTE };
    expect(movementFormAfterDeletion(form, [CON_RETIRO], TODAY, RETIRO)).toBe(form);
  });
});

describe("movimientos con instrumento", () => {
  const GGAL: ManualAssetDTO = {
    id: "a-ggal", nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones", valuaciones: [],
    movimientos: [{ id: "m1", fecha: "2026-06-10", tipo: "aporte", monto: 500_000, cantidad: 5 }],
    instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 0, desde: "2026-01-01", ultimoPrecio: null, pendiente: false },
  };
  const aporte = movement({ assetId: "a-ggal" });

  it("cambiar la fecha de un aporte vuelve a la cantidad propuesta", () => {
    const editada = editMovementQuantity(aporte, "7");
    expect(editada).toMatchObject({ cantidad: "7", cantidadEditada: true });
    expect(movementDraftWithQuantityReset(editada, { fecha: "2026-11-01" })).toMatchObject({
      fecha: "2026-11-01", cantidadEditada: false,
    });
  });

  it("un aporte con instrumento manda cantidad y no valor", () => {
    expect(movementRequest(aporte, TODAY, [GGAL], 5)?.body).toEqual({
      fecha: "2026-11-30", tipo: "aporte", monto: 500000, cantidad: 5,
    });
    expect(movementRequest({ ...aporte, valor: "1.000" }, TODAY, [GGAL], 5)?.body).not.toHaveProperty("valor");
    expect(movementRequest(editMovementQuantity(aporte, "7"), TODAY, [GGAL], 5)?.body).toMatchObject({ cantidad: 7 });
    expect(movementRequest(aporte, TODAY, [GGAL], null)).toBeNull();
  });

  it("la corrección con instrumento manda cantidad y no valor", () => {
    expect(movementUpdateRequest({ ...aporte, valor: "1.000" }, TODAY, "m1", [GGAL], 5)).toEqual({
      id: "a-ggal", movementId: "m1", body: { fecha: "2026-11-30", tipo: "aporte", monto: 500000, cantidad: 5 },
    });
    expect(movementUpdateRequest(aporte, TODAY, "m1", [GGAL], null)).toBeNull();
  });

  it("corregir un movimiento con cantidad la copia formateada y editada", () => {
    expect(movementCorrectionDraft("a-ggal", GGAL.movimientos[0], [GGAL])).toMatchObject({ cantidad: "5", cantidadEditada: true });
  });

  it("la fila de un movimiento con cantidad la muestra", () => {
    expect(shown(movementRows([GGAL], "a-ggal")[0].detalle)).toMatch(/· 5 GGAL$/);
  });

  it("movementPriceQuery pide el precio del instrumento en la moneda del activo", () => {
    expect(movementPriceQuery(aporte, [GGAL], TODAY)).toEqual({ fuente: "acciones", ticker: "GGAL", fecha: "2026-11-30", moneda: "ARS" });
    expect(movementPriceQuery(movement({ assetId: "a-bonos" }), [BONOS], TODAY)).toBeNull();
    expect(movementPriceQuery({ ...aporte, fecha: "2026-12-02" }, [GGAL], TODAY)).toBeNull();
  });

  it("valueOptions saca las inversiones con instrumento", () => {
    expect(valueOptions([BONOS, GGAL]).map(({ id }) => id)).toEqual(["a-bonos"]);
  });
});

describe("instrumentAssetOf y movementQuantityHint", () => {
  const GGAL: InstrumentAsset = {
    ...BONOS, id: "a-ggal", nombre: "GGAL", clase: "acciones", movimientos: [],
    instrumento: { ticker: "GGAL", fuente: "acciones", desde: "2026-06-10", cantidadInicial: 15, ultimoPrecio: null, pendiente: false },
  };
  const QUOTE = { fecha: "2026-12-03", precio: 4625, unidad: 1 };

  it("devuelve la inversión solo si sigue un instrumento", () => {
    expect(instrumentAssetOf([BONOS, GGAL], "a-ggal")).toBe(GGAL);
    expect(instrumentAssetOf([BONOS, GGAL], "a-bonos")).toBeNull();
    expect(instrumentAssetOf([BONOS, GGAL], "")).toBeNull();
  });

  it("un aporte muestra solo el precio y un retiro suma la tenencia", () => {
    expect(shown(movementQuantityHint(GGAL, "aporte", "2026-12-01", QUOTE))).toContain("cierre del 03/12");
    expect(movementQuantityHint(GGAL, "aporte", "2026-12-01", QUOTE)).not.toContain("Tenías");
    expect(shown(movementQuantityHint(GGAL, "retiro", "2026-12-01", QUOTE))).toMatch(/cierre del 03\/12\) · Tenías 15 acciones$/);
    expect(movementQuantityHint(GGAL, "retiro", "2026-12-01", undefined)).toBe("Tenías 15 acciones");
    expect(movementQuantityHint(GGAL, "aporte", "2026-12-01", undefined)).toBe("");
  });

  it("al corregir un retiro la tenencia no cuenta el movimiento corregido", () => {
    const withMovements: InstrumentAsset = {
      ...GGAL,
      instrumento: { ...GGAL.instrumento, cantidadInicial: 0 },
      movimientos: [
        { id: "m-aporte", fecha: "2026-11-01", tipo: "aporte", monto: 1, cantidad: 129 },
        { id: "m-retiro", fecha: "2026-11-15", tipo: "retiro", monto: 1, cantidad: 80 },
      ],
    };
    expect(movementQuantityHint(withMovements, "retiro", "2026-12-01", undefined)).toBe("Tenías 49 acciones");
    expect(movementQuantityHint(withMovements, "retiro", "2026-12-01", undefined, "m-retiro")).toBe("Tenías 129 acciones");
  });
});
