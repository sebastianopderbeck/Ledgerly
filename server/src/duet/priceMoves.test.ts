import { describe, expect, it } from "vitest";
import type { BymaQuotes } from "../fx/instrumentPrices.js";
import { priceMoves, toPercent, type PriceMovesInput } from "./priceMoves.js";

const at = (iso: string) => new Date(`${iso}:00-03:00`);

const MARTES = at("2026-12-22T11:20");
const FERIADOS = new Set(["2026-12-08", "2026-12-25"]);

const CIERRES = [
  { fecha: "2026-11-20", cierre: 80 },
  { fecha: "2026-12-14", cierre: 125 },
  { fecha: "2026-12-18", cierre: 100 },
  { fecha: "2026-12-21", cierre: 110 },
];

const quotes = (precio: number, tomado = MARTES, operado = true): BymaQuotes =>
  ({ tomado, cotizaciones: new Map([["GGAL", { precio, operado }]]) });

const moves = (changes: Partial<PriceMovesInput> = {}) => priceMoves({
  fuente: "acciones", ticker: "GGAL", cierres: CIERRES, quotes: null, cambio24h: null, holidays: FERIADOS, at: MARTES, ...changes,
});

describe("toPercent", () => {
  it("redondea a dos decimales y no deja un cero negativo", () => {
    expect(toPercent(0.123456)).toBe(12.35);
    expect(Object.is(toPercent(-0.000001), 0)).toBe(true);
  });
});

describe("priceMoves en BYMA", () => {
  it("cuenta la última rueda completa contra la anterior, la semana y el mes", () => {
    expect(moves()).toMatchObject({
      precio: { fecha: "2026-12-21", hora: null, viejo: false },
      variacion: { dia: 10, semana: -12, mes: 37.5 },
      hoyVa: null,
    });
  });

  it("el lunes cuenta la del viernes", () => {
    const lunes = moves({ at: at("2026-12-21T11:20"), cierres: CIERRES.slice(0, 3) });
    expect(lunes?.precio).toEqual({ fecha: "2026-12-18", hora: null, viejo: false });
    expect(lunes?.variacion.dia).toBe(-20);
  });

  it("lo que va del día queda aparte y no cambia el cierre", () => {
    const cierres = [...CIERRES, { fecha: "2026-12-22", cierre: 999 }];
    expect(moves({ cierres, quotes: quotes(121) })).toMatchObject({
      precio: { fecha: "2026-12-21" }, variacion: { dia: 10 }, hoyVa: { porcentaje: 10, hora: "11:20" },
    });
  });

  it("solo cuenta lo de hoy si operó y el precio es de hoy, pasados 20 minutos de la apertura", () => {
    expect(moves({ quotes: quotes(121, MARTES, false) })?.hoyVa).toBeNull();
    expect(moves({ quotes: quotes(121, at("2026-12-22T10:49")) })?.hoyVa).toBeNull();
    expect(moves({ quotes: quotes(121, at("2026-12-21T17:00")) })?.hoyVa).toBeNull();
    expect(moves({ quotes: quotes(121, at("2026-12-22T10:50")) })?.hoyVa).toEqual({ porcentaje: 10, hora: "10:50" });
  });

  it("si falta el último cierre lo marca viejo y no compara con lo de hoy", () => {
    expect(moves({ cierres: CIERRES.slice(0, 3), quotes: quotes(121) })).toMatchObject({
      precio: { fecha: "2026-12-18", viejo: true }, hoyVa: null,
    });
  });

  it("después de un feriado cuenta la rueda anterior, sin tomar un cierre guardado en el feriado", () => {
    const cierres = [{ fecha: "2026-12-04", cierre: 100 }, { fecha: "2026-12-07", cierre: 105 }, { fecha: "2026-12-08", cierre: 105 }];
    expect(moves({ at: at("2026-12-09T11:20"), cierres })).toMatchObject({
      precio: { fecha: "2026-12-07", viejo: false }, variacion: { dia: 5 },
    });
  });

  it("si no hay cierre cercano deja la variación en null, y sin cierres devuelve null", () => {
    expect(moves({ cierres: CIERRES.slice(2) })?.variacion).toEqual({ dia: 10, semana: null, mes: null });
    expect(moves({ cierres: [] })).toBeNull();
  });
});

describe("priceMoves en cripto", () => {
  const velas = [{ fecha: "2026-12-15", cierre: 50 }, { fecha: "2026-12-21", cierre: 80 }, { fecha: "2026-12-22", cierre: 100 }];
  const crypto = (changes: Partial<PriceMovesInput> = {}) =>
    moves({ fuente: "cripto", ticker: "BTC", cierres: velas, cambio24h: 0.031, ...changes });

  it("el día son las últimas 24 horas, con el precio de ahora", () => {
    expect(crypto()).toMatchObject({
      precio: { fecha: "2026-12-22", hora: "11:20", viejo: false },
      variacion: { dia: 3.1, semana: 100, mes: null },
      hoyVa: null,
    });
  });

  it("sin el dato de 24 horas no lo reemplaza por otro, y sin la vela de hoy lo marca viejo", () => {
    expect(crypto({ cambio24h: null })?.variacion.dia).toBeNull();
    expect(crypto({ cierres: velas.slice(0, 2) })?.precio).toEqual({ fecha: "2026-12-21", hora: null, viejo: true });
  });
});
