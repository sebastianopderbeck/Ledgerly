import { describe, it, expect } from "vitest";
import type { ManualAssetDTO, NetWorthDTO, NetWorthItemDTO, NetWorthMonthDTO } from "@ledgerly/shared";
import {
  ASSET_TYPE_LABELS, ASSET_TYPES, assetDraftFrom, assetPriceQuery, assetRequest, draftWithClase, draftWithInstrument,
  draftWithOrigin, draftWithQuantityReset, draftWithTipo, editQuantity, isAssetOrigin, itemsBySide,
  latestValuation, missingPropertyHint, movementsNewestFirst, netWorthChartSeries, valuationsNewestFirst, type AssetDraft,
} from "./netWorth.js";

const TODAY = "2026-10-03";
const DATES = { today: TODAY, yearStart: "2026-01-01" };

const item = (id: string, lado: NetWorthItemDTO["lado"], fuente: NetWorthItemDTO["fuente"]): NetWorthItemDTO => ({
  id, lado, fuente, label: id, detalle: "", fecha: "2026-10-01", moneda: "ARS",
  montoOriginal: 1000, ars: 1000, usd: 1, assetId: null,
});

const ahorros: ManualAssetDTO = {
  id: "a-ahorros", nombre: "Ahorros", tipo: "ahorro", moneda: "USD", clase: null, movimientos: [], instrumento: null,
  valuaciones: [{ fecha: "2026-08-01", monto: 4000 }, { fecha: "2026-10-01", monto: 5000 }],
};

const casa: ManualAssetDTO = {
  id: "a-casa", nombre: "Casa", tipo: "inmueble", moneda: "USD", clase: null, movimientos: [], instrumento: null, valuaciones: [{ fecha: "2026-10-01", monto: 90_000 }],
};

const draft = (overrides: Partial<AssetDraft> = {}): AssetDraft => ({
  nombre: "Plazo fijo", tipo: "plazo_fijo", moneda: "ARS", monto: "1.500.000", fecha: TODAY, clase: null, origen: "tenia",
  instrumento: null, cantidad: "", cantidadEditada: false, cantidadInicial: "", ...overrides,
});

const TOTALS = {
  activosArs: 17_500_000, pasivosArs: 10_068_000, netoArs: 7_432_000,
  activosUsd: 17_500, pasivosUsd: 10_068, netoUsd: 7_432,
};

const netWorth = (items: NetWorthItemDTO[], activosManuales: ManualAssetDTO[]): NetWorthDTO => ({
  fecha: TODAY, usdOficial: 1000, usdOficialFecha: TODAY, uva: null, uvaFecha: null,
  totales: TOTALS, items, evolucion: [], activosManuales,
});

describe("tipos de activo", () => {
  it("tiene una etiqueta por cada tipo, en el orden del selector", () => {
    expect(ASSET_TYPES).toEqual(["cuenta", "ahorro", "plazo_fijo", "inversion", "inmueble", "otro"]);
    expect(ASSET_TYPES.map((tipo) => ASSET_TYPE_LABELS[tipo])).toEqual([
      "Cuenta", "Ahorros", "Plazo fijo", "Inversiones", "Inmueble", "Otro",
    ]);
  });
});

describe("itemsBySide", () => {
  it("separa activos y pasivos sin cambiar el orden", () => {
    const items = [item("auto", "activo", "auto"), item("plan", "pasivo", "plan_auto"), item("c", "activo", "manual")];
    const { activos, pasivos } = itemsBySide(items);
    expect(activos.map((current) => current.id)).toEqual(["auto", "c"]);
    expect(pasivos.map((current) => current.id)).toEqual(["plan"]);
  });
});

describe("valuaciones", () => {
  it("latestValuation da la de fecha más nueva", () => {
    expect(latestValuation(ahorros)).toEqual({ fecha: "2026-10-01", monto: 5000 });
    expect(latestValuation({ ...ahorros, valuaciones: [] })).toBeNull();
  });

  it("valuationsNewestFirst ordena de la más nueva a la más vieja", () => {
    expect(valuationsNewestFirst(ahorros).map((valuacion) => valuacion.fecha)).toEqual(["2026-10-01", "2026-08-01"]);
  });
});

describe("assetDraftFrom", () => {
  it("un activo nuevo arranca vacío, en pesos y con fecha de hoy", () => {
    expect(assetDraftFrom(null, DATES)).toEqual({
      nombre: "", tipo: "cuenta", moneda: "ARS", monto: "", fecha: TODAY, clase: null, origen: "tenia",
      instrumento: null, cantidad: "", cantidadEditada: false, cantidadInicial: "",
    });
  });

  it("al editar trae el activo, la última valuación con puntos de miles y la fecha de hoy", () => {
    expect(assetDraftFrom(ahorros, DATES)).toEqual({
      nombre: "Ahorros", tipo: "ahorro", moneda: "USD", monto: "5.000", fecha: TODAY, clase: null, origen: "tenia",
      instrumento: null, cantidad: "", cantidadEditada: false, cantidadInicial: "",
    });
  });

  it("una inversión nueva arranca con lo que ya tenías al 1 de enero", () => {
    expect(assetDraftFrom(null, DATES, "inversion")).toMatchObject({
      tipo: "inversion", origen: "tenia", fecha: "2026-01-01", clase: null,
    });
  });

  it("al editar una inversión trae su clase", () => {
    expect(assetDraftFrom({ ...ahorros, tipo: "inversion", clase: "cripto" }, DATES).clase).toBe("cripto");
  });
});

describe("movimientos y origen", () => {
  it("movementsNewestFirst ordena del más nuevo al más viejo", () => {
    const conMovimientos: ManualAssetDTO = {
      ...ahorros, tipo: "inversion", clase: "bonos",
      movimientos: [{ id: "m1", fecha: "2026-03-01", tipo: "aporte", monto: 1, cantidad: null }, { id: "m2", fecha: "2026-06-01", tipo: "retiro", monto: 1, cantidad: null }],
    };
    expect(movementsNewestFirst(conMovimientos).map(({ id }) => id)).toEqual(["m2", "m1"]);
  });

  it("isAssetOrigin reconoce solo los dos orígenes", () => {
    expect(isAssetOrigin("ahora")).toBe(true);
    expect(isAssetOrigin("despues")).toBe(false);
  });
});

describe("origen y tipo de una inversión", () => {
  it("La pongo ahora lleva la fecha a hoy y Ya la tenía al 1 de enero", () => {
    const nueva = assetDraftFrom(null, DATES, "inversion");
    expect(draftWithOrigin(nueva, "ahora", DATES)).toMatchObject({ origen: "ahora", fecha: TODAY });
    expect(draftWithOrigin({ ...nueva, fecha: TODAY }, "tenia", DATES)).toMatchObject({ origen: "tenia", fecha: "2026-01-01" });
  });

  it("pasar a inversión en un alta propone el 1 de enero y dejarla borra la clase", () => {
    const nueva = assetDraftFrom(null, DATES);
    expect(draftWithTipo(nueva, "inversion", DATES, true)).toMatchObject({ tipo: "inversion", origen: "tenia", fecha: "2026-01-01" });
    const inversion = { ...draft({ tipo: "inversion" }), clase: "bonos" as const };
    expect(draftWithTipo(inversion, "ahorro", DATES, true)).toMatchObject({ tipo: "ahorro", clase: null });
  });

  it("al editar, pasar a inversión no toca la fecha", () => {
    const editando = assetDraftFrom(ahorros, DATES);
    expect(draftWithTipo(editando, "inversion", DATES, false)).toMatchObject({ tipo: "inversion", fecha: TODAY });
  });
});

describe("assetRequest", () => {
  it("crea con el body completo y el nombre recortado", () => {
    expect(assetRequest(draft({ nombre: "  Plazo fijo  " }), null, TODAY, null)).toEqual({
      kind: "create",
      body: { nombre: "Plazo fijo", tipo: "plazo_fijo", moneda: "ARS", valuacion: { fecha: TODAY, monto: 1_500_000 } },
    });
  });

  it("sin cambios al editar no manda nada", () => {
    expect(assetRequest(assetDraftFrom(ahorros, DATES), ahorros, TODAY, null)).toBeNull();
  });

  it("cambiar solo el valor manda la valuación con hoy", () => {
    expect(assetRequest({ ...assetDraftFrom(ahorros, DATES), monto: "6.000" }, ahorros, TODAY, null)).toEqual({
      kind: "update", id: "a-ahorros", body: { valuacion: { fecha: TODAY, monto: 6000 } },
    });
  });

  it("cambiar solo nombre y tipo no manda valuación", () => {
    const changed = { ...assetDraftFrom(ahorros, DATES), nombre: "Dólares", tipo: "plazo_fijo" as const };
    expect(assetRequest(changed, ahorros, TODAY, null)).toEqual({
      kind: "update", id: "a-ahorros", body: { nombre: "Dólares", tipo: "plazo_fijo" },
    });
  });

  it("cambiar solo la fecha manda la valuación con esa fecha", () => {
    expect(assetRequest({ ...assetDraftFrom(ahorros, DATES), fecha: "2026-09-15" }, ahorros, TODAY, null)).toEqual({
      kind: "update", id: "a-ahorros", body: { valuacion: { fecha: "2026-09-15", monto: 5000 } },
    });
  });

  it.each([
    ["nombre vacío", draft({ nombre: "   " })],
    ["nombre de más de 60", draft({ nombre: "x".repeat(61) })],
    ["valor inválido", draft({ monto: "abc" })],
    ["valor vacío", draft({ monto: "" })],
    ["fecha futura", draft({ fecha: "2026-10-04" })],
    ["sin fecha", draft({ fecha: "" })],
  ])("con %s no hay pedido", (_caso, invalid) => {
    expect(assetRequest(invalid, null, TODAY, null)).toBeNull();
  });
});

describe("assetRequest de inversiones", () => {
  const inversion = draft({ nombre: "Binance", tipo: "inversion", moneda: "USD", monto: "2.000" });

  it("una inversión sin clase no se puede guardar", () => {
    expect(assetRequest(inversion, null, TODAY, null)).toBeNull();
  });

  it("el alta manda la clase y, con La pongo ahora, el aporte inicial", () => {
    expect(assetRequest({ ...inversion, clase: "cripto", origen: "ahora" }, null, TODAY, null)).toEqual({
      kind: "create",
      body: {
        nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", aporteInicial: true,
        valuacion: { fecha: TODAY, monto: 2000 },
      },
    });
    expect(assetRequest({ ...inversion, clase: "cripto" }, null, TODAY, null)).toMatchObject({
      body: { clase: "cripto", valuacion: { fecha: TODAY, monto: 2000 } },
    });
    expect(assetRequest({ ...inversion, clase: "cripto" }, null, TODAY, null)).not.toHaveProperty("body.aporteInicial");
  });

  it("un activo que no es inversión no manda clase ni aporte", () => {
    expect(assetRequest(draft({ origen: "ahora" }), null, TODAY, null)?.body).not.toHaveProperty("clase");
    expect(assetRequest(draft({ origen: "ahora" }), null, TODAY, null)?.body).not.toHaveProperty("aporteInicial");
  });

  it("al editar manda la clase si cambió y pide elegirla en una inversión vieja", () => {
    const binance: ManualAssetDTO = { ...ahorros, id: "a-bin", nombre: "Binance", tipo: "inversion", clase: "cripto" };
    expect(assetRequest({ ...assetDraftFrom(binance, DATES), clase: "acciones" }, binance, TODAY, null)).toEqual({
      kind: "update", id: "a-bin", body: { clase: "acciones" },
    });
    const vieja: ManualAssetDTO = { ...binance, clase: null };
    expect(assetRequest({ ...assetDraftFrom(vieja, DATES), monto: "6.000" }, vieja, TODAY, null)).toBeNull();
  });
});

describe("netWorthChartSeries", () => {
  const months: NetWorthMonthDTO[] = [{ periodo: "2026-10", ...TOTALS }];

  it("en dólares usa los totales en USD", () => {
    expect(netWorthChartSeries(months, "USD")).toEqual([
      { id: "Activos", data: [{ x: "2026-10", y: 17_500 }] },
      { id: "Pasivos", data: [{ x: "2026-10", y: 10_068 }] },
      { id: "Patrimonio neto", data: [{ x: "2026-10", y: 7_432 }] },
    ]);
  });

  it("en pesos usa los totales en ARS", () => {
    expect(netWorthChartSeries(months, "ARS").map((serie) => serie.data[0].y)).toEqual([17_500_000, 10_068_000, 7_432_000]);
  });
});

describe("missingPropertyHint", () => {
  const hipoteca = item("hipoteca", "pasivo", "hipoteca");

  it("avisa con hipoteca y sin inmueble", () => {
    expect(missingPropertyHint(netWorth([hipoteca], [ahorros]))).toBe(true);
  });

  it("no avisa si hay un inmueble", () => {
    expect(missingPropertyHint(netWorth([hipoteca], [ahorros, casa]))).toBe(false);
  });

  it("no avisa sin hipoteca", () => {
    expect(missingPropertyHint(netWorth([item("auto", "activo", "auto")], []))).toBe(false);
  });
});

describe("borradores con instrumento", () => {
  const GGAL = { ticker: "GGAL", fuente: "acciones" as const };
  const AAPL = { ticker: "AAPL", fuente: "cedears" as const };
  const inversion = draft({ nombre: "", tipo: "inversion", clase: "acciones", monto: "100.000", origen: "ahora" });

  it("elegir un instrumento pone el ticker como nombre sin pisar uno propio", () => {
    expect(draftWithInstrument(inversion, GGAL).nombre).toBe("GGAL");
    expect(draftWithInstrument({ ...inversion, nombre: "Mi cartera" }, GGAL).nombre).toBe("Mi cartera");
    expect(draftWithInstrument({ ...inversion, nombre: "GGAL", instrumento: GGAL }, AAPL).nombre).toBe("AAPL");
  });

  it("elegir un instrumento resetea la cantidad", () => {
    const editada = editQuantity(inversion, "10");
    expect(draftWithInstrument(editada, GGAL)).toMatchObject({ cantidad: "", cantidadEditada: false });
  });

  it("cambiar la clase saca el instrumento que no es de esa clase", () => {
    const con = draftWithInstrument(inversion, GGAL);
    expect(draftWithClase(con, "acciones").instrumento).toEqual(GGAL);
    expect(draftWithClase(con, "cripto")).toMatchObject({ clase: "cripto", instrumento: null });
  });

  it("cambiar fecha o moneda vuelve a la cantidad propuesta; cambiar el monto no", () => {
    const editada = editQuantity(inversion, "10");
    expect(editada).toMatchObject({ cantidad: "10", cantidadEditada: true });
    expect(draftWithQuantityReset(editada, { fecha: "2026-10-01" })).toMatchObject({ fecha: "2026-10-01", cantidadEditada: false });
    expect(draftWithQuantityReset(editada, { moneda: "USD" })).toMatchObject({ moneda: "USD", cantidadEditada: false });
    expect({ ...editada, monto: "5" }.cantidadEditada).toBe(true);
  });

  it("assetPriceQuery solo existe con instrumento y fecha válida", () => {
    const con = draftWithInstrument(inversion, GGAL);
    expect(assetPriceQuery(con, TODAY)).toEqual({ fuente: "acciones", ticker: "GGAL", fecha: TODAY, moneda: "ARS" });
    expect(assetPriceQuery(inversion, TODAY)).toBeNull();
    expect(assetPriceQuery({ ...con, fecha: "2026-10-04" }, TODAY)).toBeNull();
  });

  it("el alta con instrumento manda la cantidad", () => {
    const con = draftWithInstrument(inversion, GGAL);
    expect(assetRequest(con, null, TODAY, 108)).toEqual({
      kind: "create",
      body: {
        nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones", aporteInicial: true,
        valuacion: { fecha: TODAY, monto: 100000 }, instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 108 },
      },
    });
    expect(assetRequest(editQuantity(con, "50"), null, TODAY, 108)?.body).toMatchObject({ instrumento: { cantidad: 50 } });
    expect(assetRequest(con, null, TODAY, null)).toBeNull();
  });

  it("editar un activo con instrumento no manda valuación", () => {
    const asset: ManualAssetDTO = {
      id: "a-ggal", nombre: "GGAL", tipo: "inversion", moneda: "ARS", clase: "acciones", movimientos: [],
      valuaciones: [{ fecha: "2026-10-01", monto: 100000 }],
      instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 1000, desde: "2026-01-01", ultimoPrecio: null, pendiente: false },
    };
    const editando = assetDraftFrom(asset, DATES);
    expect(editando.cantidadInicial).toBe("1.000");
    expect(assetRequest(editando, asset, TODAY, null)).toBeNull();
    expect(assetRequest({ ...editando, nombre: "Mi GGAL", cantidadInicial: "1.200", monto: "9" }, asset, TODAY, null)).toEqual({
      kind: "update", id: "a-ggal", body: { nombre: "Mi GGAL", cantidadInicial: 1200 },
    });
  });
});
