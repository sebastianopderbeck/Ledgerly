import { describe, it, expect } from "vitest";
import type { InstrumentAsset } from "@ledgerly/shared";
import { closeOn, instrumentValuations, mergeCloses, needsMep, valuationDates } from "./instrumentValuations.js";
import type { DailyClose } from "./instrumentValuations.js";

const HOY = "2026-12-04";

type InstrumentFields = Partial<InstrumentAsset["instrumento"]>;

const build = (
  fields: Partial<Omit<InstrumentAsset, "instrumento">> = {},
  instrumento: InstrumentFields = {},
): InstrumentAsset => ({
  id: "a1",
  nombre: "GGAL",
  tipo: "inversion",
  moneda: "ARS",
  clase: "acciones",
  valuaciones: [],
  movimientos: [
    { id: "m1", fecha: "2026-10-15", tipo: "aporte", monto: 0, cantidad: 10 },
    { id: "m2", fecha: "2026-11-10", tipo: "aporte", monto: 0, cantidad: 5 },
  ],
  instrumento: {
    ticker: "GGAL", fuente: "acciones", cantidadInicial: 0, desde: "2026-10-15", ultimoPrecio: null, pendiente: false, ...instrumento,
  },
  ...fields,
});

const closes = (entries: Record<string, number>): DailyClose[] =>
  Object.entries(entries).map(([fecha, cierre]) => ({ fecha, cierre }));

const CIERRES = closes({
  "2026-10-15": 100, "2026-10-30": 110, "2026-11-10": 120, "2026-11-28": 130, "2026-12-03": 140,
});

describe("valuationDates", () => {
  it("incluye alta, movimientos, fines de mes y hoy", () => {
    expect(valuationDates(build(), HOY)).toEqual(["2026-10-15", "2026-10-31", "2026-11-10", "2026-11-30", "2026-12-04"]);
  });
});

describe("closeOn", () => {
  it("devuelve el último cierre hasta la fecha dentro de 7 días", () => {
    expect(closeOn(CIERRES, "2026-11-12")).toEqual({ fecha: "2026-11-10", cierre: 120 });
    expect(closeOn(CIERRES, "2026-11-20")).toBeNull();
    expect(closeOn(CIERRES, "2026-10-14")).toBeNull();
  });
});

describe("mergeCloses", () => {
  it("data912 gana en la misma fecha y los propios cubren el resto", () => {
    expect(mergeCloses(
      [{ fecha: "2026-12-01", cierre: 100 }, { fecha: "2026-12-03", cierre: 110 }],
      [{ fecha: "2026-11-30", cierre: 90 }, { fecha: "2026-12-01", cierre: 999 }, { fecha: "2026-12-02", cierre: 105 }],
    )).toEqual([
      { fecha: "2026-11-30", cierre: 90 }, { fecha: "2026-12-01", cierre: 100 },
      { fecha: "2026-12-02", cierre: 105 }, { fecha: "2026-12-03", cierre: 110 },
    ]);
  });
});

describe("needsMep", () => {
  it("es verdadero cuando la moneda difiere de la nativa", () => {
    expect(needsMep(build())).toBe(false);
    expect(needsMep(build({ moneda: "USD" }))).toBe(true);
    expect(needsMep(build({ moneda: "ARS" }, { fuente: "cripto" }))).toBe(true);
  });
});

describe("instrumentValuations", () => {
  const run = (asset: InstrumentAsset, cierres: DailyClose[], mep: Map<string, number> = new Map(), precioActual: number | null = null) =>
    instrumentValuations({ asset, cierres, mep, hoy: HOY, precioActual });

  it("valúa tenencia por cierre en cada fecha", () => {
    const result = run(build(), CIERRES);
    expect(result.valuaciones.map(({ monto }) => monto)).toEqual([1000, 1100, 1800, 1950, 2100]);
    expect(result.ultimoPrecio).toEqual({ fecha: "2026-12-03", precio: 140 });
  });

  it("usa el precio actual para hoy", () => {
    const result = run(build(), CIERRES, new Map(), 150);
    expect(result.valuaciones.at(-1)?.monto).toBe(2250);
    expect(result.ultimoPrecio).toEqual({ fecha: "2026-12-04", precio: 150 });
  });

  it("un bono cotiza cada 100 nominales", () => {
    const asset = build(
      { movimientos: [{ id: "m1", fecha: "2026-12-01", tipo: "aporte", monto: 0, cantidad: 2000 }] },
      { fuente: "bonos", desde: "2026-12-01" },
    );
    const result = run(asset, closes({ "2026-12-01": 50000 }));
    expect(result.valuaciones[0]).toEqual({ fecha: "2026-12-01", monto: 1000000 });
  });

  describe("conversión con MEP", () => {
    const usdAsset = build({ moneda: "USD", movimientos: [] }, { cantidadInicial: 10, desde: "2026-11-30" });
    const arsCierres = closes({ "2026-11-30": 1500, "2026-12-03": 1600 });

    it("divide con el MEP de cada fecha", () => {
      const result = run(usdAsset, arsCierres, new Map([["2026-11-30", 1500], ["2026-12-04", 1600]]));
      expect(result.valuaciones.map(({ monto }) => monto)).toEqual([10, 10]);
      expect(result.ultimoPrecio?.precio).toBe(1);
    });

    it("multiplica un cripto en pesos", () => {
      const asset = build(
        { moneda: "ARS", clase: "cripto", movimientos: [] },
        { fuente: "cripto", ticker: "BTC", cantidadInicial: 3, desde: "2026-11-30" },
      );
      const result = run(asset, closes({ "2026-11-30": 2 }), new Map([["2026-11-30", 1000], ["2026-12-04", 1000]]));
      expect(result.valuaciones[0]).toEqual({ fecha: "2026-11-30", monto: 6000 });
    });

    it("sin MEP para una fecha no la genera", () => {
      const result = run(usdAsset, arsCierres, new Map([["2026-11-30", 1500]]));
      expect(result.valuaciones).toEqual([{ fecha: "2026-11-30", monto: 10 }]);
    });
  });

  it("no estira un cierre de más de 7 días", () => {
    const asset = build({
      movimientos: [{ id: "m1", fecha: "2026-11-20", tipo: "aporte", monto: 0, cantidad: 10 }],
    }, { desde: "2026-11-20" });
    const result = run(asset, closes({ "2026-11-20": 100 }));
    const fechas = result.valuaciones.map(({ fecha }) => fecha);
    expect(fechas).toEqual(["2026-11-20"]);
    expect(result.ultimoPrecio?.fecha).toBe("2026-11-20");
  });

  it("sin cierres devuelve vacío", () => {
    expect(run(build(), [])).toEqual({ valuaciones: [], ultimoPrecio: null });
  });
});
