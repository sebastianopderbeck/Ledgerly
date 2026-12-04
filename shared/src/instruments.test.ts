import { describe, expect, it } from "vitest";
import type { InvestmentMovementDTO, ManualAssetDTO } from "./dtos.js";
import { firstOversold, holdingOn, type InstrumentAsset } from "./instruments.js";

const movement = (id: string, fecha: string, tipo: InvestmentMovementDTO["tipo"], cantidad: number): InvestmentMovementDTO => ({
  id, fecha, tipo, monto: 100, cantidad,
});

const buildAsset = (movimientos: InvestmentMovementDTO[]): InstrumentAsset => {
  const asset: ManualAssetDTO = {
    id: "a1",
    nombre: "Broker",
    tipo: "inversion",
    moneda: "ARS",
    clase: "acciones",
    valuaciones: [],
    movimientos,
    instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 10, desde: "2026-01-01", ultimoPrecio: null, pendiente: false },
  };
  return asset as InstrumentAsset;
};

describe("holdingOn", () => {
  it("suma la inicial, los aportes y resta los retiros hasta la fecha", () => {
    const asset = buildAsset([movement("m1", "2026-03-01", "aporte", 5), movement("m2", "2026-06-01", "retiro", 3)]);
    expect(holdingOn(asset, "2025-12-31")).toBe(0);
    expect(holdingOn(asset, "2026-01-01")).toBe(10);
    expect(holdingOn(asset, "2026-03-01")).toBe(15);
    expect(holdingOn(asset, "2026-07-01")).toBe(12);
  });
});

describe("firstOversold", () => {
  it("devuelve la primera fecha sin tenencia", () => {
    expect(firstOversold(buildAsset([movement("m1", "2026-02-01", "retiro", 20)]))).toBe("2026-02-01");
    expect(firstOversold(buildAsset([]))).toBeNull();
  });

  it("tolera decimales de cripto", () => {
    const asset = buildAsset([movement("m1", "2026-02-01", "aporte", 0.1), movement("m2", "2026-02-02", "aporte", 0.2), movement("m3", "2026-02-03", "retiro", 10.3)]);
    expect(firstOversold(asset)).toBeNull();
  });
});
