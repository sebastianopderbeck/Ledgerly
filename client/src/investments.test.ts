import { describe, it, expect } from "vitest";
import type { CashFlowMonthDTO, InvestmentBridge } from "@ledgerly/shared";
import { formatMoney } from "./format.js";
import {
  alertLabel, amountIn, bridgeStepLabel, bridgeSteps, classLabel, investmentYears, startDateLabel, fundingBarSegments, fundingRows,
  fundingSummary, gainColor, gainSubtitle, investmentPeriod, otherCurrency, periodInflation, rendimientoLabel, yearStartOf,
  type FundingSummary,
} from "./investments.js";

const TODAY = "2026-12-01";

const month = (mes: string, overrides: Partial<CashFlowMonthDTO> = {}): CashFlowMonthDTO => ({
  mes, estado: "completo", ingreso: 3_000, conSac: false, tarjetas: 1_000, hipoteca: 600, auto: 200, servicios: 100,
  suscripciones: 100, egresos: 2_000, margen: 1_000, tasaAhorro: 0.33, faltantes: [], estimados: [], ...overrides,
});

const money = (ars: number, usd = ars / 1000) => ({ ars, usd });

const bridge = (fields: Partial<InvestmentBridge> = {}): InvestmentBridge => ({
  inicio: money(1000), inicioFecha: "2026-01-01", aportes: money(400), retiros: money(0), aporteNeto: money(400),
  hoy: money(2000), hoyFecha: "2026-11-30", ganancia: money(600), rendimiento: { ars: 0.43, usd: 0.43 },
  sinValuar: money(0), aportesPorMes: [], avisos: [], ...fields,
});

describe("investmentPeriod", () => {
  it("va del 1 de enero del primer año al 31 de diciembre del último, sin pasar de hoy", () => {
    expect(investmentPeriod({ kind: "years", years: ["2025", "2026"] }, TODAY)).toEqual({ desde: "2025-01-01", hasta: TODAY });
    expect(investmentPeriod({ kind: "years", years: ["2025"] }, TODAY)).toEqual({ desde: "2025-01-01", hasta: "2025-12-31" });
  });

  it("con todos los años no manda desde", () => {
    expect(investmentPeriod({ kind: "all" }, TODAY)).toEqual({ desde: undefined, hasta: TODAY });
  });
});

describe("yearStartOf", () => {
  it("es el 1 de enero del último año elegido, o del año de hoy", () => {
    expect(yearStartOf({ kind: "years", years: ["2025", "2026"] }, TODAY)).toBe("2026-01-01");
    expect(yearStartOf({ kind: "all" }, TODAY)).toBe("2026-01-01");
  });
});

describe("fundingSummary", () => {
  const meses = [
    month("2026-01"),
    month("2026-02", { margen: 800, ingreso: 2_800 }),
    month("2026-10", { estado: "incompleto", margen: null, faltantes: ["Resumen Visa", "Recibo de sueldo"] }),
    month("2026-12", { estado: "en_curso", margen: null }),
    month("2027-01", { estado: "proyectado" }),
  ];
  const aportes = [{ mes: "2026-01", ars: 900 }, { mes: "2026-12", ars: 5_000 }];

  it("suma solo los meses completos del período y compara con los aportes de esos meses", () => {
    expect(fundingSummary(meses, "2026-01-01", TODAY, aportes, [])).toEqual({
      ingresos: 5_800, tarjetas: 2_000, hipoteca: 1_200, otros: 800, volvioDelTrading: 0, libre: 1_800,
      cartera: 900, trading: 0, invertido: 900, porcentaje: 0.5, sinInvertir: 900, excedente: 0, meses: 2,
      notas: ["Sin octubre 2026: falta resumen Visa y recibo de sueldo", "Sin diciembre 2026: todavía no cerró"],
    });
  });

  it("lo que pusiste de más en el trading cuenta como invertido", () => {
    const trading = [{ mes: "2026-01", ars: 500 }, { mes: "2026-02", ars: -200 }, { mes: "2026-12", ars: 4_000 }];
    expect(fundingSummary(meses, "2026-01-01", TODAY, aportes, trading)).toMatchObject({
      volvioDelTrading: 0, libre: 1_800, cartera: 900, trading: 300, invertido: 1_200, porcentaje: 1_200 / 1_800,
      sinInvertir: 600, excedente: 0,
    });
  });

  it("lo que sacaste de más del trading se suma a lo que te quedó libre", () => {
    const trading = [{ mes: "2026-01", ars: 100 }, { mes: "2026-02", ars: -700 }];
    expect(fundingSummary(meses, "2026-01-01", TODAY, aportes, trading)).toMatchObject({
      volvioDelTrading: 600, libre: 2_400, trading: 0, invertido: 900, porcentaje: 900 / 2_400, sinInvertir: 1_500,
    });
  });

  it("si se aportó más de lo libre lo cuenta como excedente", () => {
    const summary = fundingSummary([month("2026-01")], "2026-01-01", TODAY, [{ mes: "2026-01", ars: 1_300 }], []);
    expect(summary).toMatchObject({ sinInvertir: 0, excedente: 300, porcentaje: 1.3 });
  });

  it("con un margen negativo y sin aportes no inventa un excedente", () => {
    const summary = fundingSummary([month("2026-01", { margen: -200 })], "2026-01-01", TODAY, [], []);
    expect(summary).toMatchObject({ libre: -200, invertido: 0, porcentaje: null, sinInvertir: 0, excedente: 0 });
  });

  it("con un margen negativo, lo que se aportó es todo excedente", () => {
    const summary = fundingSummary([month("2026-01", { margen: -200 })], "2026-01-01", TODAY, [{ mes: "2026-01", ars: 100 }], []);
    expect(summary).toMatchObject({ excedente: 100, sinInvertir: 0 });
  });

  it("sin meses completos no calcula el porcentaje pero deja las notas", () => {
    const summary = fundingSummary([meses[2]], "2026-01-01", TODAY, aportes, [{ mes: "2026-10", ars: 700 }]);
    expect(summary).toMatchObject({ meses: 0, libre: 0, trading: 0, porcentaje: null });
    expect(summary.notas).toEqual(["Sin octubre 2026: falta resumen Visa y recibo de sueldo"]);
  });
});

const SUMMARY: FundingSummary = {
  ingresos: 5_800, tarjetas: 2_000, hipoteca: 1_200, otros: 800, volvioDelTrading: 0, libre: 1_800, cartera: 900,
  trading: 0, invertido: 900, porcentaje: 0.5, sinInvertir: 900, excedente: 0, meses: 2, notas: [],
};

describe("fundingRows", () => {
  it("resta los gastos fijos de los ingresos hasta lo que te quedó libre", () => {
    expect(fundingRows(SUMMARY)).toEqual([
      { label: "Ingresos", value: formatMoney(5_800, "ARS"), total: false },
      { label: "Tarjetas de crédito", value: `− ${formatMoney(2_000, "ARS")}`, total: false },
      { label: "Crédito hipotecario", value: `− ${formatMoney(1_200, "ARS")}`, total: false },
      { label: "Auto, servicios y suscripciones", value: `− ${formatMoney(800, "ARS")}`, total: false },
      { label: "Te quedó libre", value: formatMoney(1_800, "ARS"), total: true },
    ]);
  });

  it("suma lo que volvió del trading antes de lo libre", () => {
    const rows = fundingRows({ ...SUMMARY, volvioDelTrading: 600, libre: 2_400 });
    expect(rows.slice(-2)).toEqual([
      { label: "Volvió del trading", value: `+ ${formatMoney(600, "ARS")}`, total: false },
      { label: "Te quedó libre", value: formatMoney(2_400, "ARS"), total: true },
    ]);
  });
});

describe("fundingBarSegments", () => {
  it("parte lo libre entre la cartera y lo que no se invirtió", () => {
    expect(fundingBarSegments(SUMMARY)).toEqual([
      { id: "cartera", label: "A la cartera", valor: 900, color: "primary.main" },
      { id: "sinInvertir", label: "Quedó en la cuenta o se gastó fuera de lo registrado", valor: 900, color: "action.disabled" },
    ]);
  });

  it("suma el trading como otra parte cuando pusiste más de lo que sacaste", () => {
    const segments = fundingBarSegments({ ...SUMMARY, trading: 300, invertido: 1_200, sinInvertir: 600 });
    expect(segments.map(({ id, valor }) => [id, valor])).toEqual([["cartera", 900], ["trading", 300], ["sinInvertir", 600]]);
    expect(segments[1]).toMatchObject({ label: "Al trading", color: "secondary.main" });
  });

  it("no dibuja una cartera negativa", () => {
    expect(fundingBarSegments({ ...SUMMARY, cartera: -100, invertido: -100, sinInvertir: 1_800 })[0].valor).toBe(0);
  });
});

describe("periodInflation", () => {
  it("acumula el IPC publicado de los meses del período", () => {
    const inflation = [
      { periodo: "2025-12", variacionMensual: 9 },
      { periodo: "2026-01", variacionMensual: 2 },
      { periodo: "2026-02", variacionMensual: 3 },
    ];
    expect(periodInflation(inflation, "2026-01-01", TODAY)).toBeCloseTo(5.06, 5);
    expect(periodInflation(inflation, "2027-01-01", "2027-02-01")).toBeNull();
  });
});

describe("bridgeSteps", () => {
  it("apila inicio, aportes y rendimiento hasta lo de hoy", () => {
    expect(bridgeSteps(bridge(), "ARS")).toEqual([
      { paso: "Inicio", base: 0, valor: 1000, negativo: false },
      { paso: "Aportes", base: 1000, valor: 400, negativo: false },
      { paso: "Rendimiento", base: 1400, valor: 600, negativo: false },
      { paso: "Hoy", base: 0, valor: 2000, negativo: false },
    ]);
  });

  it("con retiros netos o pérdida el escalón baja", () => {
    const steps = bridgeSteps(bridge({ aporteNeto: money(-200), ganancia: money(-300), hoy: money(500) }), "ARS");
    expect(steps[1]).toEqual({ paso: "Aportes", base: 800, valor: 200, negativo: true });
    expect(steps[2]).toEqual({ paso: "Rendimiento", base: 500, valor: 300, negativo: true });
  });

  it("usa la moneda elegida", () => {
    expect(bridgeSteps(bridge(), "USD")[0].valor).toBe(1);
  });
});

describe("etiquetas", () => {
  it("gainColor marca en rojo solo las pérdidas", () => {
    expect(gainColor(-1)).toBe("error");
    expect(gainColor(0)).toBe("success");
  });

  it("classLabel llama Otras a lo que no tiene clase", () => {
    expect(classLabel(null)).toBe("Otras");
    expect(classLabel("cripto")).toBe("Cripto");
  });

  it("alertLabel explica cada aviso y nombra la inversión si la clase tiene varias", () => {
    const alerta = { aviso: "aportes_sin_valor" as const, activoId: "a", hoyFecha: "2026-10-15", sinValuar: money(500_000) };
    expect(alertLabel(alerta, null, "ARS")).toBe(`+ ${formatMoney(500_000, "ARS")} sin valuar`);
    expect(alertLabel({ ...alerta, aviso: "valor_viejo" }, null, "ARS")).toBe("Último valor: 15 de octubre");
    expect(alertLabel({ ...alerta, aviso: "valor_viejo" }, "Lemon", "ARS")).toBe("Lemon: último valor 15 de octubre");
    expect(alertLabel(alerta, "Lemon", "ARS")).toBe(`Lemon: + ${formatMoney(500_000, "ARS")} sin valuar`);
    expect(alertLabel({ ...alerta, aviso: "precio_pendiente" }, "GGAL", "ARS")).toBe(
      "GGAL: falta actualizar el precio; el último cambio todavía no está en el valor",
    );
    expect(alertLabel({ ...alerta, aviso: "precio_pendiente" }, null, "ARS")).toMatch(/^Falta actualizar/);
  });

  it("startDateLabel muestra el día del inicio y el año si es de otro", () => {
    expect(startDateLabel("2026-01-01", "2026-01-01")).toBe("al 1 de enero");
    expect(startDateLabel("2025-12-15", "2026-01-01")).toBe("al 15 de diciembre de 2025");
    expect(startDateLabel(null, "2026-01-01")).toBe("");
  });
});

describe("formato del rendimiento", () => {
  it("amountIn y otherCurrency eligen la moneda", () => {
    expect(amountIn(money(2000), "USD")).toBe(2);
    expect(otherCurrency("ARS")).toBe("USD");
    expect(otherCurrency("USD")).toBe("ARS");
  });

  it("rendimientoLabel muestra el signo o una raya sin dato", () => {
    expect(rendimientoLabel(0.2)).toBe("+20,0%");
    expect(rendimientoLabel(null)).toBe("—");
  });

  it("gainSubtitle compara con el IPC solo en pesos", () => {
    const rendimiento = { ars: 0.2, usd: -0.15 };
    expect(gainSubtitle(rendimiento, "ARS", 21)).toBe("+20,0% · IPC del período 21,0%");
    expect(gainSubtitle(rendimiento, "ARS", null)).toBe("+20,0%");
    expect(gainSubtitle(rendimiento, "USD", 21)).toBe("−15,0%");
  });
});

describe("investmentYears", () => {
  it("junta los años de valores y movimientos", () => {
    const asset = {
      id: "a", nombre: "A", tipo: "inversion" as const, moneda: "ARS" as const, clase: "bonos" as const,
      valuaciones: [{ fecha: "2025-12-15", monto: 1 }], movimientos: [{ id: "m", fecha: "2026-03-01", tipo: "aporte" as const, monto: 1, cantidad: null }], instrumento: null,
    };
    expect(investmentYears([asset])).toEqual(["2025", "2026"]);
  });
});

describe("bridgeStepLabel", () => {
  it("acorta Rendimiento en pantallas angostas", () => {
    expect(bridgeStepLabel("Rendimiento", true)).toBe("Rend.");
    expect(bridgeStepLabel("Rendimiento", false)).toBe("Rendimiento");
    expect(bridgeStepLabel("Aportes", true)).toBe("Aportes");
  });
});
