import { describe, expect, it } from "vitest";
import type { InstrumentAsset } from "@ledgerly/shared";
import { investmentReturn } from "./investmentReturn.js";

const HOY = "2026-12-22";
const CIERRES = [{ fecha: "2026-12-01", cierre: 100 }, { fecha: "2026-12-15", cierre: 120 }, { fecha: HOY, cierre: 150 }];
const MEP: Record<string, number> = { "2026-12-01": 1000, "2026-12-15": 1100, [HOY]: 1250 };

const mep = async (fecha: string) => (MEP[fecha] ? { fecha, valor: MEP[fecha] } : null);

const asset = (changes: Partial<InstrumentAsset> = {}): InstrumentAsset => ({
  id: "a1", nombre: "Prueba", tipo: "inversion", moneda: "ARS", clase: "acciones", valuaciones: [],
  movimientos: [{ id: "m1", fecha: "2026-12-01", tipo: "aporte", monto: 1000, cantidad: 10 }],
  instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 0, desde: "2026-12-01", ultimoPrecio: null, pendiente: false },
  ...changes,
});

describe("investmentReturn", () => {
  it("da el rendimiento desde la compra en pesos y en dólares", async () => {
    expect(await investmentReturn([asset()], CIERRES, HOY, mep)).toEqual({ ars: 50, usd: 20 });
  });

  it("junta las compras del mismo ticker", async () => {
    const segunda = asset({
      id: "a2", movimientos: [{ id: "m2", fecha: "2026-12-15", tipo: "aporte", monto: 1200, cantidad: 10 }],
      instrumento: { ...asset().instrumento, desde: "2026-12-15" },
    });
    expect((await investmentReturn([asset(), segunda], CIERRES, HOY, mep)).ars).toBe(36.36);
  });

  it("sin dólar MEP o sin precios no inventa un número", async () => {
    expect(await investmentReturn([asset()], CIERRES, HOY, async () => null)).toEqual({ ars: null, usd: null });
    expect(await investmentReturn([asset()], [], HOY, mep)).toEqual({ ars: null, usd: null });
  });
});
