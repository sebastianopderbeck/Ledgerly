import { describe, it, expect } from "vitest";
import { formatLocalDate, formatMoney, formatMoneyOrDash, formatPercentOrDash, formatSignedPercent, formatSignedUsdt, formatSignedUsdtCompact, formatUsdt, formatUva } from "./format.js";

describe("formatSignedPercent", () => {
  it("antepone + a las subas, redondeando a un decimal", () => {
    expect(formatSignedPercent(4.24)).toBe("+4,2%");
    expect(formatSignedPercent(41.93)).toBe("+41,9%");
    expect(formatSignedPercent(4.72)).toBe("+4,7%");
  });

  it("antepone el signo menos tipográfico a las bajas", () => {
    expect(formatSignedPercent(-3.1)).toBe("−3,1%");
    expect(formatSignedPercent(-0.99)).toBe("−1,0%");
  });

  it("cero, o lo que redondea a cero, va sin signo", () => {
    expect(formatSignedPercent(0)).toBe("0,0%");
    expect(formatSignedPercent(-0.04)).toBe("0,0%");
    expect(formatSignedPercent(0.04)).toBe("0,0%");
  });
});
describe("formatUva", () => {
  it("usa separadores es-AR y sufijo UVA", () => {
    expect(formatUva(76960.84)).toBe("76.960,84 UVA");
    expect(formatUva(699.6)).toBe("699,60 UVA");
  });
});

describe("formatLocalDate", () => {
  it("devuelve la fecha local en formato año-mes-día", () => {
    expect(formatLocalDate("2026-07-05T12:00:00.000Z")).toBe("2026-07-05");
  });
});

describe("formatMoneyOrDash", () => {
  it("formatea el monto como formatMoney", () => {
    expect(formatMoneyOrDash(813.1, "USD")).toBe(formatMoney(813.1, "USD"));
  });

  it("sin monto muestra un guion", () => {
    expect(formatMoneyOrDash(null, "ARS")).toBe("—");
  });
});

describe("formatPercentOrDash", () => {
  it("formatea el porcentaje con un decimal", () => {
    expect(formatPercentOrDash(15)).toBe("15,0%");
  });

  it("devuelve un guion si no hay valor", () => {
    expect(formatPercentOrDash(null)).toBe("—");
  });
});

describe("formatUsdt", () => {
  it("no muestra decimales desde 100", () => {
    expect(formatUsdt(2468.4)).toBe("2.468");
  });

  it("muestra hasta dos decimales bajo 100", () => {
    expect(formatUsdt(0.57)).toBe("0,57");
  });

  it("escribe los negativos con el signo menos tipográfico", () => {
    expect(formatUsdt(-2468.4)).toBe("−2.468");
    expect(formatUsdt(-0.57)).toBe("−0,57");
    expect(formatUsdt(-0.001)).toBe("0");
  });
});

describe("formatSignedUsdt", () => {
  it("usa el signo menos tipográfico en las bajas", () => {
    expect(formatSignedUsdt(-5281.6)).toBe("−5.282");
  });

  it("antepone + a las subas", () => {
    expect(formatSignedUsdt(95)).toBe("+95");
  });

  it("no lleva signo en cero", () => {
    expect(formatSignedUsdt(0)).toBe("0");
  });
});

describe("formatSignedUsdtCompact", () => {
  it("abrevia en miles desde 1000 con una coma decimal", () => {
    expect(formatSignedUsdtCompact(3812)).toBe("+3,8k");
    expect(formatSignedUsdtCompact(-5281)).toBe("−5,3k");
    expect(formatSignedUsdtCompact(12000)).toBe("+12k");
  });

  it("usa el formato normal bajo 1000", () => {
    expect(formatSignedUsdtCompact(950)).toBe("+950");
    expect(formatSignedUsdtCompact(-20.5)).toBe("−20,5");
    expect(formatSignedUsdtCompact(0)).toBe("0");
  });
});
