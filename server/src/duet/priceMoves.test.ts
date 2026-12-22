import { describe, expect, it } from "vitest";
import type { BymaQuotes } from "../fx/instrumentPrices.js";
import { priceMoves, toPercent, type PriceMovesInput } from "./priceMoves.js";

const at = (iso: string) => new Date(`${iso}:00-03:00`);

const MARTES = at("2026-12-22T18:05");
const FERIADOS = new Set(["2026-12-08", "2026-12-25"]);

const CIERRES = [
  { fecha: "2026-11-20", cierre: 80 },
  { fecha: "2026-12-15", cierre: 125 },
  { fecha: "2026-12-18", cierre: 98 },
  { fecha: "2026-12-21", cierre: 100 },
];

const quotes = (precio: number, tomado = MARTES, operado = true): BymaQuotes =>
  ({ tomado, cotizaciones: new Map([["GGAL", { precio, operado }]]) });

const moves = (changes: Partial<PriceMovesInput> = {}) =>
  priceMoves({ fuente: "acciones", ticker: "GGAL", cierres: CIERRES, quotes: quotes(110), holidays: FERIADOS, at: MARTES, ...changes });

describe("toPercent", () => {
  it("redondea a dos decimales y no deja un cero negativo", () => {
    expect(toPercent(0.123456)).toBe(12.35);
    expect(Object.is(toPercent(-0.000001), 0)).toBe(true);
  });
});

describe("priceMoves en BYMA", () => {
  it("compara el precio en vivo con el cierre anterior, el de hace una semana y el de hace un mes", () => {
    expect(moves()).toMatchObject({
      precio: { fecha: "2026-12-22", hora: "18:05", esCierre: false, viejo: false },
      variacion: { dia: 10, semana: -12, mes: 37.5 },
    });
  });

  it("usa la hora en que se tomó el precio, no la de la consulta", () => {
    expect(moves({ quotes: quotes(110, at("2026-12-22T16:40")) })?.precio).toMatchObject({ hora: "16:40", esCierre: false });
    expect(moves({ fuente: "bonos", quotes: quotes(110, at("2026-12-22T17:40")) })?.precio.esCierre).toBe(true);
  });

  it("el precio en vivo reemplaza al del historial con la misma fecha", () => {
    const cierres = [...CIERRES, { fecha: "2026-12-22", cierre: 999 }];
    expect(moves({ cierres })?.variacion.dia).toBe(10);
  });

  it("sin operaciones en el día se queda con el último cierre y lo marca viejo", () => {
    expect(moves({ quotes: quotes(100, MARTES, false) })).toMatchObject({
      precio: { fecha: "2026-12-21", hora: null, esCierre: true, viejo: true },
      variacion: { dia: 2.04 },
    });
  });

  it("si la lista en vivo no responde usa el último cierre", () => {
    expect(moves({ quotes: null })?.precio).toMatchObject({ fecha: "2026-12-21", viejo: true });
  });

  it("un feriado no inventa un precio del día ni lo marca viejo", () => {
    const feriado = at("2026-12-25T18:05");
    const cierres = [...CIERRES, { fecha: "2026-12-24", cierre: 105 }];
    expect(moves({ at: feriado, quotes: quotes(105, feriado), cierres })).toMatchObject({
      precio: { fecha: "2026-12-24", esCierre: true, viejo: false },
      variacion: { dia: 5 },
    });
  });

  it("si no hay cierre cercano deja la variación en null", () => {
    expect(moves({ cierres: [{ fecha: "2026-12-21", cierre: 100 }] })?.variacion).toEqual({ dia: 10, semana: null, mes: null });
    expect(moves({ cierres: [{ fecha: "2026-10-01", cierre: 100 }] })?.variacion.dia).toBeNull();
  });

  it("sin ningún precio devuelve null", () => {
    expect(moves({ cierres: [], quotes: null })).toBeNull();
  });
});

describe("priceMoves en cripto", () => {
  const velas = [{ fecha: "2026-12-15", cierre: 50 }, { fecha: "2026-12-21", cierre: 80 }, { fecha: "2026-12-22", cierre: 100 }];

  it("toma la vela en curso como precio de ahora", () => {
    expect(moves({ fuente: "cripto", ticker: "BTC", cierres: velas, quotes: null })).toMatchObject({
      precio: { fecha: "2026-12-22", hora: "18:05", esCierre: false, viejo: false },
      variacion: { dia: 25, semana: 100, mes: null },
    });
  });

  it("si falta la vela de hoy lo marca viejo", () => {
    expect(moves({ fuente: "cripto", ticker: "BTC", cierres: velas.slice(0, 2), quotes: null })?.precio)
      .toEqual({ fecha: "2026-12-21", hora: null, esCierre: false, viejo: true });
  });
});
