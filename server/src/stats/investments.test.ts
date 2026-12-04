import { describe, it, expect } from "vitest";
import type { InvestmentMovementDTO, ManualAssetDTO } from "@ledgerly/shared";
import { buildInvestments, firstInvestmentDate, investmentAssets, investmentRateDates } from "./investments.js";

const MEP = new Map([
  ["2025-12-15", 900], ["2025-12-20", 950], ["2026-01-01", 1000], ["2026-01-05", 1000], ["2026-06-10", 1200],
  ["2026-10-15", 1400], ["2026-11-23", 1480], ["2026-11-24", 1490], ["2026-11-30", 1500], ["2026-12-01", 1500],
]);
const DESDE = "2026-01-01";
const HASTA = "2026-12-01";
const MEP_HASTA = { fecha: "2026-11-28", valor: 1500 };

type AssetFields = Partial<ManualAssetDTO> & Pick<ManualAssetDTO, "id">;

const asset = (fields: AssetFields): ManualAssetDTO => ({
  nombre: fields.id, tipo: "inversion", moneda: "ARS", clase: "bonos", valuaciones: [], movimientos: [], instrumento: null, ...fields,
});

const mov = (id: string, fecha: string, tipo: InvestmentMovementDTO["tipo"], monto: number): InvestmentMovementDTO =>
  ({ id, fecha, tipo, monto, cantidad: null });

const bonos = asset({
  id: "bonos", clase: "bonos", moneda: "ARS",
  valuaciones: [{ fecha: "2026-01-01", monto: 1_000_000 }, { fecha: "2026-11-30", monto: 1_800_000 }],
  movimientos: [mov("m1", "2026-06-10", "aporte", 500_000)],
});

const cripto = asset({
  id: "cripto", clase: "cripto", moneda: "USD",
  valuaciones: [{ fecha: "2026-01-01", monto: 2000 }, { fecha: "2026-11-30", monto: 3000 }],
  movimientos: [mov("m2", "2026-06-10", "aporte", 500), mov("m3", "2026-06-10", "retiro", 100)],
});

const onlyClass = (assets: ManualAssetDTO[]) => buildInvestments(assets, DESDE, HASTA, MEP, MEP_HASTA).clases[0];

describe("buildInvestments: el puente de una clase", () => {
  it("bonos en pesos: gana en pesos y pierde en dólares por la devaluación", () => {
    const clase = onlyClass([bonos]);
    expect(clase).toMatchObject({
      clase: "bonos", activoIds: ["bonos"], inicioFecha: "2026-01-01", hoyFecha: "2026-11-30",
      inicio: { ars: 1_000_000, usd: 1000 }, hoy: { ars: 1_800_000, usd: 1200 }, avisos: [],
    });
    expect(clase.aportes.ars).toBe(500_000);
    expect(clase.ganancia.ars).toBe(300_000);
    expect(clase.rendimiento.ars).toBeCloseTo(0.2, 5);
    expect(clase.ganancia.usd).toBeCloseTo(-216.67, 2);
    expect(clase.rendimiento.usd).toBeCloseTo(-0.1529, 4);
  });

  it("cripto en dólares: descuenta los retiros", () => {
    const clase = onlyClass([cripto]);
    expect(clase.aporteNeto.usd).toBe(400);
    expect(clase.retiros).toEqual({ ars: 120_000, usd: 100 });
    expect(clase.ganancia.usd).toBe(600);
    expect(clase.rendimiento.usd).toBeCloseTo(0.25, 5);
    expect(clase.ganancia.ars).toBe(2_020_000);
  });
});

describe("buildInvestments: con cuánto empezaste", () => {
  it("toma la última valuación anterior al período y cuenta los movimientos posteriores a ella", () => {
    const clase = onlyClass([asset({
      id: "a", valuaciones: [{ fecha: "2025-12-15", monto: 100 }, { fecha: "2026-11-30", monto: 300 }],
      movimientos: [mov("m", "2025-12-20", "aporte", 50)],
    })]);
    expect(clase.inicioFecha).toBe("2025-12-15");
    expect(clase.aportes.ars).toBe(50);
    expect(clase.ganancia.ars).toBe(150);
  });

  it("sin valuación previa, la primera del período es el inicio si no hubo movimientos antes", () => {
    const clase = onlyClass([asset({
      id: "a", valuaciones: [{ fecha: "2026-01-05", monto: 100 }, { fecha: "2026-11-30", monto: 130 }],
    })]);
    expect(clase.inicioFecha).toBe("2026-01-05");
    expect(clase.inicio.ars).toBe(100);
    expect(clase.ganancia.ars).toBe(30);
  });

  it("si la plata entró como aporte el mismo día del primer valor, arranca de cero", () => {
    const clase = onlyClass([asset({
      id: "a", valuaciones: [{ fecha: "2026-06-10", monto: 500 }], movimientos: [mov("m", "2026-06-10", "aporte", 500)],
    })]);
    expect(clase.inicioFecha).toBeNull();
    expect(clase.inicio).toEqual({ ars: 0, usd: 0 });
    expect(clase.aportes.ars).toBe(500);
    expect(clase.ganancia.ars).toBe(0);
  });
});

describe("buildInvestments: avisos", () => {
  it("un aporte posterior al último valor queda afuera del puente y se avisa", () => {
    const clase = onlyClass([{ ...bonos, movimientos: [...bonos.movimientos, mov("m9", "2026-12-01", "aporte", 300_000)] }]);
    expect(clase.aportes.ars).toBe(500_000);
    expect(clase.ganancia.ars).toBe(300_000);
    expect(clase.sinValuar).toEqual({ ars: 300_000, usd: 200 });
    expect(clase.avisos).toEqual(["aportes_sin_valor"]);
  });

  it("un último valor de hace más de 30 días se avisa", () => {
    const clase = onlyClass([asset({
      id: "a", valuaciones: [{ fecha: "2026-01-01", monto: 100 }, { fecha: "2026-10-15", monto: 120 }],
    })]);
    expect(clase.avisos).toEqual(["valor_viejo"]);
  });

  const withInstrument = (ultimaFecha: string | null, pendiente: boolean): ManualAssetDTO => asset({
    id: "ggal", valuaciones: [{ fecha: "2026-01-01", monto: 100 }, { fecha: "2026-12-01", monto: 120 }],
    instrumento: {
      ticker: "GGAL", fuente: "acciones", cantidadInicial: 10, desde: "2026-01-01", pendiente,
      ultimoPrecio: ultimaFecha ? { fecha: ultimaFecha, precio: 12 } : null,
    },
  });

  it("una inversión con instrumento pendiente avisa precio_pendiente", () => {
    const resultado = buildInvestments([withInstrument("2026-12-01", true)], DESDE, HASTA, MEP, MEP_HASTA);
    expect(resultado.clases[0].alertas).toEqual([
      expect.objectContaining({ aviso: "precio_pendiente", activoId: "ggal", hoyFecha: "2026-12-01" }),
    ]);
    expect(resultado.total.avisos).toContain("precio_pendiente");
  });

  it("valor_viejo de un instrumento mira la fecha del precio con 7 días", () => {
    const viejo = onlyClass([withInstrument("2026-11-23", false)]);
    expect(viejo.alertas).toEqual([expect.objectContaining({ aviso: "valor_viejo", hoyFecha: "2026-11-23" })]);
    expect(onlyClass([withInstrument("2026-11-24", false)]).avisos).toEqual([]);
  });

  it("una manual con valuación de hace 8 días no avisa", () => {
    const manual = asset({ id: "m", valuaciones: [{ fecha: "2026-01-01", monto: 100 }, { fecha: "2026-11-23", monto: 120 }] });
    expect(onlyClass([manual]).avisos).toEqual([]);
  });
});

describe("buildInvestments: clases y total", () => {
  const vieja = asset({ id: "vieja", clase: null, valuaciones: [{ fecha: "2026-01-01", monto: 10 }, { fecha: "2026-11-30", monto: 10 }] });

  it("ordena bonos, acciones, cripto y deja las sin clase al final", () => {
    const dto = buildInvestments([vieja, cripto, bonos], DESDE, HASTA, MEP, MEP_HASTA);
    expect(dto.clases.map(({ clase }) => clase)).toEqual(["bonos", "cripto", null]);
    expect(dto.clases.map(({ activoIds }) => activoIds)).toEqual([["bonos"], ["cripto"], ["vieja"]]);
  });

  it("el total suma las clases y junta los aportes por mes", () => {
    const dto = buildInvestments([bonos, cripto], DESDE, HASTA, MEP, MEP_HASTA);
    expect(dto).toMatchObject({ desde: DESDE, hasta: HASTA, mep: MEP_HASTA });
    expect(dto.total.ganancia.ars).toBe(2_320_000);
    expect(dto.total.aportesPorMes).toEqual([{ mes: "2026-06", ars: 980_000 }]);
    expect(dto.total.rendimiento.ars).toBeCloseTo(2_320_000 / 3_980_000, 5);
    expect(dto.total.inicioFecha).toBe("2026-01-01");
    expect(dto.total.hoyFecha).toBe("2026-11-30");
  });

  it("un activo sin valor hasta el final del período no entra en las clases pero sí en los activos", () => {
    const dto = buildInvestments([bonos], "2025-01-01", "2025-12-31", MEP, MEP_HASTA);
    expect(dto.clases).toEqual([]);
    expect(dto.activos.map(({ id }) => id)).toEqual(["bonos"]);
    expect(dto.total.hoy).toEqual({ ars: 0, usd: 0 });
  });
});

describe("helpers", () => {
  it("investmentAssets deja solo las inversiones", () => {
    expect(investmentAssets([bonos, { ...bonos, id: "caja", tipo: "ahorro", clase: null }]).map(({ id }) => id)).toEqual(["bonos"]);
  });

  it("firstInvestmentDate toma la fecha más vieja entre valores y movimientos", () => {
    expect(firstInvestmentDate([bonos, cripto])).toBe("2026-01-01");
    expect(firstInvestmentDate([{ ...bonos, movimientos: [mov("x", "2025-11-02", "aporte", 1)] }])).toBe("2025-11-02");
    expect(firstInvestmentDate([])).toBeNull();
  });

  it("investmentRateDates junta las fechas que necesitan cotización", () => {
    expect(investmentRateDates([bonos], DESDE, HASTA)).toEqual(["2026-01-01", "2026-06-10", "2026-11-30", "2026-12-01"]);
  });
});

describe("revisión final", () => {
  it("los aportes sin valuar cuentan en los aportes por mes", () => {
    const dto = buildInvestments(
      [{ ...bonos, movimientos: [...bonos.movimientos, mov("m9", "2026-12-01", "aporte", 300_000)] }],
      DESDE, HASTA, MEP, MEP_HASTA,
    );
    expect(dto.total.aportesPorMes).toEqual([{ mes: "2026-06", ars: 500_000 }, { mes: "2026-12", ars: 300_000 }]);
    expect(dto.total.aportes.ars).toBe(500_000);
  });

  it("un aporte anterior al período no impide tomar el primer valor como inicio", () => {
    const clase = onlyClass([asset({
      id: "a", valuaciones: [{ fecha: "2026-01-05", monto: 1100 }, { fecha: "2026-11-30", monto: 1200 }],
      movimientos: [mov("m", "2025-12-20", "aporte", 100)],
    })]);
    expect(clase.inicioFecha).toBe("2026-01-05");
    expect(clase.inicio.ars).toBe(1100);
    expect(clase.ganancia.ars).toBe(100);
  });

  it("un período que todavía no empezó no tiene clases pero devuelve los activos", () => {
    const dto = buildInvestments([bonos], "2027-01-01", HASTA, MEP, MEP_HASTA);
    expect(dto.clases).toEqual([]);
    expect(dto.activos.map(({ id }) => id)).toEqual(["bonos"]);
    expect(investmentRateDates([bonos], "2027-01-01", HASTA)).toEqual([HASTA]);
  });

  it("los avisos apuntan a la inversión que los causa, con su propia fecha", () => {
    const binance = asset({
      id: "binance", clase: "cripto", moneda: "USD", valuaciones: [{ fecha: "2026-01-01", monto: 100 }, { fecha: "2026-11-30", monto: 120 }],
    });
    const lemon = asset({
      id: "lemon", clase: "cripto", moneda: "USD", valuaciones: [{ fecha: "2026-01-01", monto: 50 }, { fecha: "2026-10-15", monto: 60 }],
      movimientos: [mov("m", "2026-11-30", "aporte", 20)],
    });
    const clase = onlyClass([binance, lemon]);
    expect(clase.alertas).toEqual([
      { aviso: "aportes_sin_valor", activoId: "lemon", hoyFecha: "2026-10-15", sinValuar: { ars: 30_000, usd: 20 } },
      { aviso: "valor_viejo", activoId: "lemon", hoyFecha: "2026-10-15", sinValuar: { ars: 30_000, usd: 20 } },
    ]);
  });
});
