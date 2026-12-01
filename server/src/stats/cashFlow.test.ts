import { describe, it, expect } from "vitest";
import type { CashFlowDTO, CashFlowMonthDTO, PayslipTipo } from "@ledgerly/shared";
import {
  buildCashFlow, incomeByMonth, installmentFloor, projectPlanPayment, projectServiceAmount, servicePays, statementAmountArs,
  statementSubscriptionsArs, subscriptionsByStatement, toCashFlowCard, ESTIMADO_SAC, ESTIMADO_SUELDO, ESTIMADO_SUSCRIPCIONES,
  FALTA_AUTO, FALTA_COTIZACION, FALTA_HIPOTECA, FALTA_RECIBO, FALTA_SAC, estimadoAuto, estimadoHipoteca, estimadoServicios,
  estimadoTarjeta, faltaResumen, subscriptionPaymentMonths, cardServicePayments, servicesByStatement, statementServicesArs,
  autoChargesByStatement, statementAutoArs,
  type CashFlowCard, type CashFlowCardService, type CashFlowInput, type CashFlowPayslip, type CashFlowPlan, type CashFlowService, type CashFlowStatement,
  type CashFlowSubscription,
} from "./cashFlow.js";

const statement = (overrides: Partial<CashFlowStatement> = {}): CashFlowStatement => ({
  issuer: "visa_signature",
  cardLabel: "Visa Signature",
  closingDate: "2026-09-03",
  dueDate: "2026-09-14",
  saldoArs: 100_000,
  saldoUsd: 0,
  suscripcionesArs: 0,
  suscripcionesUsd: 0,
  serviciosArs: 0,
  autoArs: 0,
  uploadedAt: "2026-09-05T10:00:00.000Z",
  ...overrides,
});

const payslip = (fechaPago: string, neto: number, tipo: PayslipTipo = "mensual"): CashFlowPayslip => ({ fechaPago, tipo, neto });

const TODAY = "2026-10-03";
const NO_PLAN: CashFlowPlan = { coupons: [], cuotasTotales: null, aumentoMensual: 0 };

const input = (overrides: Partial<CashFlowInput> = {}): CashFlowInput => ({
  today: TODAY,
  payslips: [],
  statements: [],
  cards: [],
  mortgage: NO_PLAN,
  auto: NO_PLAN,
  usdRates: [],
  ...overrides,
});

const mesDe = (flow: CashFlowDTO, mes: string): CashFlowMonthDTO | undefined => flow.meses.find((item) => item.mes === mes);

const icbc = (overrides: Partial<CashFlowStatement> = {}): CashFlowStatement =>
  statement({ issuer: "icbc", cardLabel: "ICBC", ...overrides });

const ejemplo = (): CashFlowInput => input({
  payslips: [payslip("2026-08-31", 1_050_000), payslip("2026-09-30", 1_100_000)],
  statements: [
    statement({ closingDate: "2026-08-04", dueDate: "2026-08-14", saldoArs: 420_000 }),
    statement({ closingDate: "2026-09-03", dueDate: "2026-09-14", saldoArs: 450_000, saldoUsd: 20 }),
    statement({ closingDate: "2026-10-02", dueDate: "2026-10-13", saldoArs: 500_000 }),
    icbc({ closingDate: "2026-08-27", dueDate: "2026-09-15", saldoArs: 100_000 }),
  ],
  cards: [
    {
      issuer: "visa_signature",
      cardLabel: "Visa Signature",
      baseMonth: "2026-10",
      closingDate: "2026-10-02",
      installments: [{ amount: 30_000, remaining: 3 }, { amount: 20_000, remaining: 1 }],
    },
    {
      issuer: "icbc", cardLabel: "ICBC", baseMonth: "2026-09", closingDate: "2026-08-27",
      installments: [{ amount: 10_000, remaining: 2 }],
    },
  ],
  mortgage: { coupons: [{ fecha: "2026-09-17", cuotaNro: 12, monto: 300_000 }], cuotasTotales: 240, aumentoMensual: 0 },
  auto: { coupons: [{ fecha: "2026-09-10", cuotaNro: 20, monto: 150_000 }], cuotasTotales: 120, aumentoMensual: 0 },
  usdRates: [
    { fecha: "2026-09-12", valor: 1_380 },
    { fecha: "2026-09-14", valor: 1_400 },
    { fecha: "2026-10-02", valor: 1_450 },
  ],
});

const visaMensual = (meses: string[]): CashFlowStatement[] =>
  meses.map((mes) => statement({ closingDate: `${mes}-03`, dueDate: `${mes}-14`, saldoArs: 100_000 }));

const recibosMensuales = (meses: string[]): CashFlowPayslip[] =>
  meses.map((mes) => payslip(`${mes}-28`, 1_000_000));

describe("statementAmountArs", () => {
  it("suma los pesos y los dólares al oficial", () => {
    expect(statementAmountArs({ saldoArs: 450_000, saldoUsd: 20 }, 1_400)).toBe(478_000);
  });

  it("sin cotización suma solo los pesos", () => {
    expect(statementAmountArs({ saldoArs: 450_000, saldoUsd: 20 }, null)).toBe(450_000);
  });

  it("un saldo a favor cuenta 0", () => {
    expect(statementAmountArs({ saldoArs: -5_000, saldoUsd: 0 }, null)).toBe(0);
  });
});

describe("subscriptionsByStatement", () => {
  it("suma los cobros de cada resumen por moneda", () => {
    const porResumen = subscriptionsByStatement([
      { statementId: "a", currency: "ARS", amount: 100 },
      { statementId: "a", currency: "USD", amount: 5 },
      { statementId: "a", currency: "ARS", amount: 50 },
      { statementId: "b", currency: "ARS", amount: 10 },
    ]);
    expect(Object.fromEntries(porResumen)).toEqual({
      a: { suscripcionesArs: 150, suscripcionesUsd: 5 },
      b: { suscripcionesArs: 10, suscripcionesUsd: 0 },
    });
  });
});

describe("statementSubscriptionsArs", () => {
  const resumen = { saldoArs: 450_000, saldoUsd: 20, suscripcionesArs: 30_000, suscripcionesUsd: 5 };

  it("suma los pesos y los dólares al oficial", () => {
    expect(statementSubscriptionsArs(resumen, 1_400)).toBe(37_000);
  });

  it("sin cotización suma solo los pesos", () => {
    expect(statementSubscriptionsArs(resumen, null)).toBe(30_000);
  });

  it("en cada moneda no pasa del saldo de esa moneda", () => {
    expect(statementSubscriptionsArs({ ...resumen, saldoArs: 10_000, saldoUsd: 0 }, 1_400)).toBe(10_000);
  });

  it("no pasa del monto del resumen", () => {
    const aFavorEnPesos = { saldoArs: -5_000, saldoUsd: 20, suscripcionesArs: 0, suscripcionesUsd: 20 };
    expect(statementSubscriptionsArs(aFavorEnPesos, 1_000)).toBe(15_000);
  });
});

describe("toCashFlowCard", () => {
  it("ancla las cuotas al mes de vencimiento y descarta las que no tienen restantes", () => {
    const card = toCashFlowCard(statement({ closingDate: "2026-10-02", dueDate: "2026-10-13" }), [
      { amount: 30_000, installmentCurrent: 1, installmentTotal: 4 },
      { amount: 20_000, installmentCurrent: 3, installmentTotal: 3 },
      { amount: 5_000, installmentCurrent: null, installmentTotal: null },
    ]);
    expect(card).toEqual({
      issuer: "visa_signature",
      cardLabel: "Visa Signature",
      baseMonth: "2026-10",
      closingDate: "2026-10-02",
      installments: [{ amount: 30_000, remaining: 3 }],
    });
  });

  it("sin cierre toma el vencimiento menos 12 días", () => {
    expect(toCashFlowCard(statement({ closingDate: null, dueDate: "2026-10-13" }), [])?.closingDate).toBe("2026-10-01");
  });

  it("sin vencimiento usa el cierre + 12 días: un cierre el 25/9 vence en octubre", () => {
    expect(toCashFlowCard(statement({ closingDate: "2026-09-25", dueDate: null }), [])?.baseMonth).toBe("2026-10");
  });

  it("sin fechas devuelve null", () => {
    expect(toCashFlowCard(statement({ closingDate: null, dueDate: null }), [])).toBeNull();
  });
});

describe("installmentFloor", () => {
  const card: CashFlowCard = {
    issuer: "visa_signature",
    cardLabel: "Visa Signature",
    baseMonth: "2026-10",
    closingDate: "2026-10-02",
    installments: [{ amount: 30_000, remaining: 3 }, { amount: 20_000, remaining: 1 }],
  };

  it("en el mes del último resumen y antes da 0", () => {
    expect(installmentFloor(card, "2026-10")).toBe(0);
    expect(installmentFloor(card, "2026-09")).toBe(0);
  });

  it("suma las cuotas a las que todavía les quedan k meses", () => {
    expect(installmentFloor(card, "2026-11")).toBe(50_000);
    expect(installmentFloor(card, "2026-12")).toBe(30_000);
    expect(installmentFloor(card, "2027-01")).toBe(30_000);
    expect(installmentFloor(card, "2027-02")).toBe(0);
  });
});

describe("projectPlanPayment", () => {
  const plan: CashFlowPlan = {
    coupons: [
      { fecha: "2026-08-17", cuotaNro: 11, monto: 290_000 },
      { fecha: "2026-09-17", cuotaNro: 12, monto: 300_000 },
    ],
    cuotasTotales: 14, aumentoMensual: 0,
  };

  it("repite la última cuota en los meses siguientes", () => {
    expect(projectPlanPayment(plan, "2026-10")).toBe(300_000);
    expect(projectPlanPayment(plan, "2026-11")).toBe(300_000);
  });

  it("no proyecta el mes de la última cuota ni los anteriores", () => {
    expect(projectPlanPayment(plan, "2026-09")).toBe(0);
    expect(projectPlanPayment(plan, "2026-08")).toBe(0);
  });

  it("deja de proyectar después de la última cuota del plan", () => {
    expect(projectPlanPayment(plan, "2026-12")).toBe(0);
  });

  it("sin cuotas totales proyecta siempre, y sin cupones da 0", () => {
    expect(projectPlanPayment({ ...plan, cuotasTotales: null }, "2030-01")).toBe(300_000);
    expect(projectPlanPayment({ coupons: [], cuotasTotales: null, aumentoMensual: 0 }, "2026-10")).toBe(0);
  });

  it("compone el aumento mensual por cada mes desde el último cupón", () => {
    const conAumento = { ...plan, aumentoMensual: 0.02 };
    expect(projectPlanPayment(conAumento, "2026-10")).toBeCloseTo(306_000, 6);
    expect(projectPlanPayment(conAumento, "2026-11")).toBeCloseTo(312_120, 6);
  });
});

describe("etiquetas de la hipoteca y el auto estimados", () => {
  it("sin aumento dicen que repiten la última cuota", () => {
    expect(estimadoHipoteca(0)).toBe("Hipoteca (última cuota)");
    expect(estimadoAuto(0)).toBe("Auto (último cupón)");
  });

  it("con aumento muestran el porcentaje mensual", () => {
    expect(estimadoHipoteca(0.0198)).toBe("Hipoteca (última cuota +2,0% por mes)");
    expect(estimadoAuto(0.0229)).toBe("Auto (último cupón +2,3% por mes)");
  });
});

describe("incomeByMonth", () => {
  it("agrupa los recibos por el mes de pago", () => {
    const mensual = payslip("2026-06-30", 1_000_000);
    const sac = payslip("2026-06-30", 500_000, "sac");
    const julio = payslip("2026-07-31", 1_050_000);
    const byMonth = incomeByMonth([mensual, sac, julio]);
    expect(byMonth.get("2026-06")).toEqual([mensual, sac]);
    expect(byMonth.get("2026-07")).toEqual([julio]);
  });
});

describe("buildCashFlow: rango", () => {
  it("sin recibos, sin resúmenes o sin resúmenes con fecha no hay flujo", () => {
    const vacio = { mesActual: "2026-10", meses: [] };
    expect(buildCashFlow(input({ statements: [statement()] }))).toEqual(vacio);
    expect(buildCashFlow(input({ payslips: [payslip("2026-09-30", 1)] }))).toEqual(vacio);
    expect(buildCashFlow(input({
      payslips: [payslip("2026-09-30", 1)],
      statements: [statement({ closingDate: null, dueDate: null })],
    }))).toEqual(vacio);
  });

  it("la historia arranca en el mayor de los dos primeros meses y termina en el mes anterior al actual", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]),
      statements: visaMensual(["2026-07", "2026-08", "2026-09"]),
    }));
    expect(flow.meses.map((mes) => mes.mes)).toEqual([
      "2026-07", "2026-08", "2026-09",
      "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03",
    ]);
    expect(flow.meses.filter((mes) => mes.mes < "2026-10").every((mes) => mes.estado === "completo" || mes.estado === "incompleto")).toBe(true);
  });
});

describe("buildCashFlow: meses cerrados", () => {
  it("arma el mes completo del ejemplo", () => {
    expect(mesDe(buildCashFlow(ejemplo()), "2026-09")).toEqual({
      mes: "2026-09",
      estado: "completo",
      ingreso: 1_100_000,
      conSac: false,
      tarjetas: 578_000,
      hipoteca: 300_000,
      auto: 150_000,
      servicios: 0,
      suscripciones: 0,
      egresos: 1_028_000,
      margen: 72_000,
      tasaAhorro: 72_000 / 1_100_000,
      faltantes: [],
      estimados: [],
    });
  });

  it("no espera una tarjeta, la hipoteca ni el auto antes de su primer mes", () => {
    expect(mesDe(buildCashFlow(ejemplo()), "2026-08")).toMatchObject({
      estado: "completo", tarjetas: 420_000, hipoteca: 0, auto: 0, margen: 630_000, faltantes: [],
    });
  });

  it("suma el recibo mensual y el SAC del mismo mes", () => {
    const flow = buildCashFlow(input({
      today: "2026-07-03",
      payslips: [payslip("2026-06-30", 1_000_000), payslip("2026-06-30", 500_000, "sac")],
      statements: visaMensual(["2026-06"]),
    }));
    expect(mesDe(flow, "2026-06")).toMatchObject({ estado: "completo", ingreso: 1_500_000, conSac: true, margen: 1_400_000 });
  });

  it("un mes sin recibo queda incompleto, sin margen ni tasa, pero con los montos conocidos", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-07", "2026-09"]),
      statements: visaMensual(["2026-07", "2026-08", "2026-09"]),
    }));
    expect(mesDe(flow, "2026-08")).toMatchObject({
      estado: "incompleto", ingreso: null, tarjetas: 100_000, egresos: 100_000, margen: null, tasaAhorro: null,
      faltantes: [FALTA_RECIBO],
    });
  });

  it("junio sin SAC lista el recibo del SAC", () => {
    const flow = buildCashFlow(input({
      today: "2026-07-03",
      payslips: [payslip("2026-06-30", 1_000_000)],
      statements: visaMensual(["2026-06"]),
    }));
    expect(mesDe(flow, "2026-06")).toMatchObject({ estado: "incompleto", ingreso: 1_000_000, margen: null, faltantes: [FALTA_SAC] });
  });

  it("imputa la tarjeta por el mes de vencimiento, sin vencimiento por cierre + 12 días, y sin fechas la ignora", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-09"]),
      statements: [
        statement({ closingDate: "2026-08-30", dueDate: "2026-09-09", saldoArs: 100_000 }),
        icbc({ closingDate: "2026-09-25", dueDate: null, saldoArs: 70_000 }),
        icbc({ closingDate: null, dueDate: null, saldoArs: 999_999 }),
      ],
    }));
    expect(mesDe(flow, "2026-09")).toMatchObject({ estado: "completo", tarjetas: 100_000 });
    expect(mesDe(flow, "2026-10")?.tarjetas).toBe(70_000);
  });

  it("dos resúmenes de la misma tarjeta que vencen en el mismo mes se suman", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-09"]),
      statements: [
        statement({ closingDate: "2026-08-20", dueDate: "2026-09-01", saldoArs: 100_000 }),
        statement({ closingDate: "2026-09-18", dueDate: "2026-09-30", saldoArs: 120_000 }),
      ],
    }));
    expect(mesDe(flow, "2026-09")?.tarjetas).toBe(220_000);
  });

  it("dos documentos del mismo resumen cuentan una vez: el subido último", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-09"]),
      statements: [
        statement({ saldoArs: 450_000, uploadedAt: "2026-09-05T10:00:00.000Z" }),
        statement({ saldoArs: 460_000, uploadedAt: "2026-09-20T10:00:00.000Z" }),
      ],
    }));
    expect(mesDe(flow, "2026-09")?.tarjetas).toBe(460_000);
  });

  it("pasa el saldo en dólares al oficial del vencimiento", () => {
    const flow = buildCashFlow(ejemplo());
    expect(mesDe(flow, "2026-09")?.tarjetas).toBe(450_000 + 20 * 1_400 + 100_000);
  });

  it("sin cotización suma solo los pesos y lista la cotización del dólar", () => {
    const flow = buildCashFlow({ ...ejemplo(), usdRates: [] });
    expect(mesDe(flow, "2026-09")).toMatchObject({
      estado: "incompleto", tarjetas: 550_000, margen: null, faltantes: [FALTA_COTIZACION],
    });
  });

  it("un saldo a favor cuenta 0 sin dejar el mes incompleto", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-09"]),
      statements: [statement({ saldoArs: -5_000 })],
    }));
    expect(mesDe(flow, "2026-09")).toMatchObject({ estado: "completo", tarjetas: 0, margen: 1_000_000 });
  });

  it("imputa hipoteca y auto por su fecha y suma dos cupones del mismo mes", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-09"]),
      statements: visaMensual(["2026-09"]),
      mortgage: {
        coupons: [{ fecha: "2026-09-01", cuotaNro: 5, monto: 100_000 }, { fecha: "2026-09-28", cuotaNro: 6, monto: 110_000 }],
        cuotasTotales: 240, aumentoMensual: 0,
      },
      auto: { coupons: [{ fecha: "2026-09-10", cuotaNro: 20, monto: 150_000 }], cuotasTotales: 120, aumentoMensual: 0 },
    }));
    expect(mesDe(flow, "2026-09")).toMatchObject({ hipoteca: 210_000, auto: 150_000, egresos: 460_000 });
  });

  it("una tarjeta que ya empezó y no tiene resumen en el mes lo lista como faltante", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-07", "2026-08", "2026-09"]),
      statements: [...visaMensual(["2026-07", "2026-08", "2026-09"]), icbc({ closingDate: "2026-07-28", dueDate: "2026-08-10" })],
    }));
    expect(mesDe(flow, "2026-07")?.faltantes).toEqual([]);
    expect(mesDe(flow, "2026-08")?.faltantes).toEqual([]);
    expect(mesDe(flow, "2026-09")?.faltantes).toEqual([faltaResumen("ICBC")]);
  });

  it("la hipoteca y el auto que ya empezaron y no tienen cupón en el mes se listan como faltantes", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-07", "2026-08", "2026-09"]),
      statements: visaMensual(["2026-07", "2026-08", "2026-09"]),
      mortgage: { coupons: [{ fecha: "2026-08-17", cuotaNro: 1, monto: 300_000 }], cuotasTotales: 240, aumentoMensual: 0 },
      auto: {
        coupons: [{ fecha: "2026-07-10", cuotaNro: 19, monto: 150_000 }, { fecha: "2026-09-10", cuotaNro: 21, monto: 150_000 }],
        cuotasTotales: 120, aumentoMensual: 0,
      },
    }));
    expect(mesDe(flow, "2026-07")?.faltantes).toEqual([]);
    expect(mesDe(flow, "2026-08")?.faltantes).toEqual([FALTA_AUTO]);
    expect(mesDe(flow, "2026-09")?.faltantes).toEqual([FALTA_HIPOTECA]);
  });

  it("un plan terminado deja de esperarse", () => {
    const flow = buildCashFlow(input({
      payslips: recibosMensuales(["2026-07", "2026-08", "2026-09"]),
      statements: visaMensual(["2026-07", "2026-08", "2026-09"]),
      mortgage: { coupons: [{ fecha: "2026-07-17", cuotaNro: 24, monto: 300_000 }], cuotasTotales: 24, aumentoMensual: 0 },
    }));
    expect(mesDe(flow, "2026-08")).toMatchObject({ estado: "completo", hipoteca: 0, faltantes: [] });
    expect(mesDe(flow, "2026-09")).toMatchObject({ estado: "completo", hipoteca: 0, faltantes: [] });
  });
});

describe("buildCashFlow: proyección", () => {
  const resumen = ({ mes, estado, ingreso, tarjetas, hipoteca, auto, margen }: CashFlowMonthDTO) =>
    ({ mes, estado, ingreso, tarjetas, hipoteca, auto, margen });

  it("reproduce la proyección del ejemplo", () => {
    const flow = buildCashFlow(ejemplo());
    expect(flow.meses.filter((mes) => mes.mes >= "2026-10").map(resumen)).toEqual([
      { mes: "2026-10", estado: "en_curso", ingreso: 1_100_000, tarjetas: 510_000, hipoteca: 300_000, auto: 150_000, margen: 140_000 },
      { mes: "2026-11", estado: "proyectado", ingreso: 1_100_000, tarjetas: 60_000, hipoteca: 300_000, auto: 150_000, margen: 590_000 },
      { mes: "2026-12", estado: "proyectado", ingreso: 1_650_000, tarjetas: 30_000, hipoteca: 300_000, auto: 150_000, margen: 1_170_000 },
      { mes: "2027-01", estado: "proyectado", ingreso: 1_100_000, tarjetas: 30_000, hipoteca: 300_000, auto: 150_000, margen: 620_000 },
      { mes: "2027-02", estado: "proyectado", ingreso: 1_100_000, tarjetas: 0, hipoteca: 300_000, auto: 150_000, margen: 650_000 },
      { mes: "2027-03", estado: "proyectado", ingreso: 1_100_000, tarjetas: 0, hipoteca: 300_000, auto: 150_000, margen: 650_000 },
    ]);
  });

  it("proyecta la hipoteca y el auto con su aumento mensual y lo anota", () => {
    const base = ejemplo();
    const flow = buildCashFlow({
      ...base,
      mortgage: { ...base.mortgage, aumentoMensual: 0.02 },
      auto: { ...base.auto, aumentoMensual: 0.05 },
    });
    expect(mesDe(flow, "2026-10")?.hipoteca).toBeCloseTo(306_000, 6);
    expect(mesDe(flow, "2026-10")?.auto).toBeCloseTo(157_500, 6);
    expect(mesDe(flow, "2026-10")?.margen).toBeCloseTo(126_500, 6);
    expect(mesDe(flow, "2026-11")?.hipoteca).toBeCloseTo(312_120, 6);
    expect(mesDe(flow, "2026-11")?.auto).toBeCloseTo(165_375, 6);
    expect(mesDe(flow, "2026-10")?.estimados).toEqual([
      ESTIMADO_SUELDO, estimadoTarjeta("ICBC"), "Hipoteca (última cuota +2,0% por mes)", "Auto (último cupón +5,0% por mes)",
    ]);
  });

  it("proyecta el sueldo con el aumento de enero por IPC, con el REM para lo no publicado, y lo anota", () => {
    const flow = buildCashFlow({
      ...ejemplo(),
      inflacion: { publicada: [{ periodo: "2026-08", variacion: 0.017 }, { periodo: "2026-09", variacion: 0.02 }], esperadaMensual: 0.01 },
    });
    const aumento = 1.02 * 1.01 ** 3;
    expect(mesDe(flow, "2026-11")?.ingreso).toBe(1_100_000);
    expect(mesDe(flow, "2026-12")?.ingreso).toBe(1_650_000);
    expect(mesDe(flow, "2026-12")?.estimados.slice(0, 2)).toEqual([ESTIMADO_SUELDO, ESTIMADO_SAC]);
    expect(mesDe(flow, "2027-01")?.ingreso).toBeCloseTo(1_100_000 * aumento, 6);
    expect(mesDe(flow, "2027-03")?.ingreso).toBeCloseTo(1_100_000 * aumento, 6);
    expect(mesDe(flow, "2027-01")?.margen).toBeCloseTo(1_100_000 * aumento - 480_000, 6);
    expect(mesDe(flow, "2027-01")?.estimados[0]).toBe("Sueldo (último neto +5,1% por aumento de enero · IPC esperado del REM)");
  });

  it("si falta el recibo del mes de aumento lo proyecta con el IPC publicado", () => {
    const meses = ["2026-05", "2026-06", "2026-07", "2026-08"];
    const flow = buildCashFlow({
      ...ejemplo(),
      today: "2026-09-10",
      payslips: [payslip("2026-08-31", 1_000_000)],
      inflacion: { publicada: meses.map((periodo) => ({ periodo, variacion: 0.02 })), esperadaMensual: 0.01 },
    });
    expect(mesDe(flow, "2026-09")?.ingreso).toBeCloseTo(1_000_000 * 1.02 ** 4, 6);
    expect(mesDe(flow, "2026-09")?.estimados[0]).toBe("Sueldo (último neto +8,2% por aumento de septiembre)");
  });

  it("el SAC estimado es la mitad del sueldo con los aumentos de enero y mayo", () => {
    const flow = buildCashFlow({ ...ejemplo(), horizon: 9, inflacion: { publicada: [], esperadaMensual: 0.01 } });
    const sueldo = 1_100_000 * 1.01 ** 8;
    expect(mesDe(flow, "2027-06")?.ingreso).toBeCloseTo(sueldo * 1.5, 6);
    expect(mesDe(flow, "2027-06")?.estimados.slice(0, 2)).toEqual([
      "Sueldo (último neto +8,3% por aumentos de enero y mayo · IPC esperado del REM)",
      "SAC (½ del sueldo estimado)",
    ]);
  });

  it("anota qué parte de cada mes es estimada", () => {
    const flow = buildCashFlow(ejemplo());
    expect(mesDe(flow, "2026-10")).toMatchObject({
      faltantes: [],
      estimados: [ESTIMADO_SUELDO, estimadoTarjeta("ICBC"), estimadoHipoteca(0), estimadoAuto(0)],
      tasaAhorro: 140_000 / 1_100_000,
    });
    expect(mesDe(flow, "2026-12")).toMatchObject({
      conSac: true,
      estimados: [ESTIMADO_SUELDO, ESTIMADO_SAC, estimadoTarjeta("Visa Signature"), estimadoTarjeta("ICBC"), estimadoHipoteca(0), estimadoAuto(0)],
    });
    expect(mesDe(flow, "2026-11")?.conSac).toBe(false);
  });

  it("una tarjeta sin cuotas pendientes se estima en 0 pero queda anotada", () => {
    const flow = buildCashFlow(ejemplo());
    expect(mesDe(flow, "2027-02")?.estimados).toContain(estimadoTarjeta("Visa Signature"));
  });

  it("usa lo real que ya está importado y lo toma como último neto", () => {
    const base = ejemplo();
    const flow = buildCashFlow({
      ...base,
      payslips: [...base.payslips, payslip("2026-10-31", 1_200_000)],
      mortgage: { ...base.mortgage, coupons: [...base.mortgage.coupons, { fecha: "2026-10-16", cuotaNro: 13, monto: 310_000 }] },
    });
    expect(mesDe(flow, "2026-10")).toMatchObject({ ingreso: 1_200_000, hipoteca: 310_000 });
    expect(mesDe(flow, "2026-10")?.estimados).toEqual([estimadoTarjeta("ICBC"), estimadoAuto(0)]);
    expect(mesDe(flow, "2026-11")).toMatchObject({ ingreso: 1_200_000, hipoteca: 310_000 });
  });

  it("un plan terminado no se proyecta", () => {
    const flow = buildCashFlow({
      ...ejemplo(),
      mortgage: { coupons: [{ fecha: "2026-09-17", cuotaNro: 24, monto: 300_000 }], cuotasTotales: 24, aumentoMensual: 0 },
    });
    expect(mesDe(flow, "2026-10")?.hipoteca).toBe(0);
    expect(mesDe(flow, "2026-10")?.estimados).not.toContain(estimadoHipoteca(0));
  });

  it("sin cotización para un saldo en USD lista la cotización pero calcula el margen", () => {
    const base = ejemplo();
    const flow = buildCashFlow({
      ...base,
      statements: [...base.statements.slice(0, 2), statement({ closingDate: "2026-10-02", dueDate: "2026-10-13", saldoArs: 500_000, saldoUsd: 10 }), base.statements[3]],
      usdRates: [],
    });
    expect(mesDe(flow, "2026-10")).toMatchObject({ tarjetas: 510_000, margen: 140_000, faltantes: [FALTA_COTIZACION] });
  });

  it("con el vencimiento en el futuro usa la cotización de hoy", () => {
    const base = ejemplo();
    const flow = buildCashFlow({
      ...base,
      statements: [...base.statements.slice(0, 2), statement({ closingDate: "2026-10-02", dueDate: "2026-10-13", saldoArs: 500_000, saldoUsd: 10 }), base.statements[3]],
      usdRates: [...base.usdRates, { fecha: "2026-10-13", valor: 1_500 }],
    });
    expect(mesDe(flow, "2026-10")?.tarjetas).toBe(500_000 + 10 * 1_450 + 10_000);
  });

  it("una tarjeta que todavía no empezó no se proyecta", () => {
    const base = ejemplo();
    const flow = buildCashFlow({
      ...base,
      statements: [...base.statements, statement({ issuer: "nueva", cardLabel: "Nueva", closingDate: "2026-10-30", dueDate: "2026-11-10", saldoArs: 80_000 })],
    });
    expect(mesDe(flow, "2026-10")?.estimados).not.toContain(estimadoTarjeta("Nueva"));
    expect(mesDe(flow, "2026-11")?.tarjetas).toBe(60_000 + 80_000);
    expect(mesDe(flow, "2026-12")?.estimados).toContain(estimadoTarjeta("Nueva"));
  });

  it("respeta el horizonte pedido", () => {
    const flow = buildCashFlow({ ...ejemplo(), horizon: 3 });
    expect(flow.meses.filter((mes) => mes.mes >= "2026-10").map((mes) => mes.mes)).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});

const servicio = (overrides: Partial<CashFlowService> = {}): CashFlowService => ({
  monto: 30_000, cadencia: "mensual", desde: "2026-09", hasta: null, montoDesde: "2026-09", ...overrides,
});

describe("servicePays", () => {
  it("un mensual paga todos los meses desde desde hasta hasta", () => {
    const luz = servicio({ hasta: "2026-11" });
    expect(["2026-08", "2026-09", "2026-11", "2026-12"].map((mes) => servicePays(luz, mes))).toEqual([false, true, true, false]);
  });

  it("un anual paga una vez por año en el mes de desde", () => {
    const abl = servicio({ cadencia: "anual", desde: "2027-01" });
    expect(["2026-12", "2027-01", "2027-02", "2027-12", "2028-01"].map((mes) => servicePays(abl, mes)))
      .toEqual([false, true, false, false, true]);
  });

  it("un bimestral paga cada 2 meses a partir de desde", () => {
    const gas = servicio({ cadencia: "bimestral", desde: "2026-10" });
    expect(["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"].map((mes) => servicePays(gas, mes)))
      .toEqual([true, false, true, false, true]);
  });
});

describe("projectServiceAmount", () => {
  it("suma el aumento mensual desde montoDesde", () => {
    expect(projectServiceAmount(servicio(), "2026-11", 0.02)).toBeCloseTo(30_000 * 1.02 ** 2, 6);
  });

  it("antes de montoDesde va el monto plano", () => {
    expect(projectServiceAmount(servicio({ montoDesde: "2026-11" }), "2026-10", 0.02)).toBe(30_000);
  });
});

describe("buildCashFlow: servicios", () => {
  const sinServicios = buildCashFlow(ejemplo());

  it("en los meses cerrados resta el monto plano desde desde y el mes sigue completo", () => {
    const flow = buildCashFlow({ ...ejemplo(), services: [servicio()] });
    const septiembre = mesDe(sinServicios, "2026-09");
    expect(mesDe(flow, "2026-08")).toMatchObject({ servicios: 0, egresos: mesDe(sinServicios, "2026-08")?.egresos });
    expect(mesDe(flow, "2026-09")).toMatchObject({
      estado: "completo",
      servicios: 30_000,
      egresos: (septiembre?.egresos ?? 0) + 30_000,
      margen: (septiembre?.margen ?? 0) - 30_000,
      faltantes: [],
    });
  });

  it("en un mes cerrado incompleto suma los servicios a los egresos sin agregar faltantes", () => {
    const payslips = [payslip("2026-08-31", 1_050_000)];
    const sinServiciosIncompleto = mesDe(buildCashFlow({ ...ejemplo(), payslips }), "2026-09");
    const flow = buildCashFlow({ ...ejemplo(), payslips, services: [servicio()] });
    expect(mesDe(flow, "2026-09")).toMatchObject({
      estado: "incompleto",
      servicios: 30_000,
      egresos: (sinServiciosIncompleto?.egresos ?? 0) + 30_000,
      faltantes: [FALTA_RECIBO],
    });
  });

  it("en los proyectados suma la inflación esperada desde montoDesde y lo anota", () => {
    const flow = buildCashFlow({
      ...ejemplo(), services: [servicio()], inflacion: { publicada: [], esperadaMensual: 0.02 },
    });
    expect(mesDe(flow, "2026-09")?.servicios).toBe(30_000);
    expect(mesDe(flow, "2026-10")?.servicios).toBeCloseTo(30_000 * 1.02, 6);
    expect(mesDe(flow, "2026-11")?.servicios).toBeCloseTo(30_000 * 1.02 ** 2, 6);
    expect(mesDe(flow, "2026-10")?.estimados.at(-1)).toBe("Servicios (último monto +2,0% por mes)");
  });

  it("sin inflación va el monto plano y la nota no lleva porcentaje", () => {
    const flow = buildCashFlow({ ...ejemplo(), services: [servicio()] });
    const noviembre = mesDe(sinServicios, "2026-11");
    expect(mesDe(flow, "2026-11")).toMatchObject({
      servicios: 30_000,
      egresos: (noviembre?.egresos ?? 0) + 30_000,
      margen: (noviembre?.margen ?? 0) - 30_000,
    });
    expect(mesDe(flow, "2026-11")?.estimados.at(-1)).toBe(estimadoServicios(0));
    expect(estimadoServicios(0)).toBe("Servicios (último monto)");
  });

  it("un bimestral solo resta y se anota en sus meses", () => {
    const flow = buildCashFlow({ ...ejemplo(), services: [servicio({ cadencia: "bimestral", desde: "2026-10", montoDesde: "2026-10" })] });
    expect(["2026-10", "2026-11", "2026-12"].map((mes) => mesDe(flow, mes)?.servicios)).toEqual([30_000, 0, 30_000]);
    expect(mesDe(flow, "2026-11")?.estimados).not.toContain(estimadoServicios(0));
  });

  it("un anual resta el total solo en su mes, con la inflación desde montoDesde", () => {
    const abl = servicio({ monto: 120_000, cadencia: "anual", desde: "2027-01", montoDesde: "2026-10" });
    const flow = buildCashFlow({ ...ejemplo(), services: [abl], inflacion: { publicada: [], esperadaMensual: 0.02 } });
    expect(["2026-12", "2027-01", "2027-02"].map((mes) => mesDe(flow, mes)?.servicios))
      .toEqual([0, expect.closeTo(120_000 * 1.02 ** 3, 6), 0]);
  });

  it("deja de restar después de hasta", () => {
    const flow = buildCashFlow({ ...ejemplo(), services: [servicio({ hasta: "2026-11" })] });
    expect(mesDe(flow, "2026-11")?.servicios).toBe(30_000);
    expect(mesDe(flow, "2026-12")?.servicios).toBe(0);
  });
});

const visaCard = { baseMonth: "2026-10", closingDate: "2026-10-02" };

const suscripcion = (overrides: Partial<CashFlowSubscription> = {}): CashFlowSubscription => ({
  issuer: "visa_signature", moneda: "ARS", monto: 5_000, cadencia: "mensual", proximoCobro: "2026-10-09", ...overrides,
});

describe("subscriptionPaymentMonths", () => {
  it("un cobro mensual va al resumen que cierra después y se paga en su vencimiento", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion(), "2027-03"))
      .toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  });

  it("saltea el cobro con fecha anterior o igual al último cierre", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ proximoCobro: "2026-09-28" }), "2027-03"))
      .toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  });

  it("un cobro posterior al cierre del mes siguiente se paga un mes después", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ proximoCobro: "2026-11-03" }), "2027-03"))
      .toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
  });

  it("un anual cae solo en el mes en que se paga", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ cadencia: "anual", proximoCobro: "2027-01-15" }), "2027-03"))
      .toEqual(["2027-02"]);
  });

  it("un bimestral cae cada 2 meses", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ cadencia: "bimestral", proximoCobro: "2026-10-20" }), "2027-03"))
      .toEqual(["2026-11", "2027-01", "2027-03"]);
  });

  it("con cierre a fin de mes y cobro el 31 cae uno por mes", () => {
    const card = { baseMonth: "2026-10", closingDate: "2026-09-30" };
    expect(subscriptionPaymentMonths(card, suscripcion({ proximoCobro: "2026-10-31" }), "2027-03"))
      .toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
  });

  it("con cierre el 28 y cobro el 30 no duplica ni saltea meses alrededor de febrero", () => {
    const card = { baseMonth: "2026-11", closingDate: "2026-10-28" };
    expect(subscriptionPaymentMonths(card, suscripcion({ proximoCobro: "2026-11-30" }), "2027-06"))
      .toEqual(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]);
  });

  it("un cobro el mismo día del cierre entra en ese resumen", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ proximoCobro: "2026-11-02" }), "2027-03"))
      .toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  });

  it("con un próximo cobro muy viejo arranca después del cierre, uno por mes", () => {
    expect(subscriptionPaymentMonths(visaCard, suscripcion({ proximoCobro: "2025-01-09" }), "2027-03"))
      .toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  });
});

describe("buildCashFlow: suscripciones de las tarjetas estimadas", () => {
  const sinSuscripciones = buildCashFlow(ejemplo());
  const tarjetasDe = (flow: CashFlowDTO, mes: string): number => mesDe(flow, mes)?.tarjetas ?? 0;

  it("pasa la suscripción de la tarjeta estimada a su columna y la nota de la tarjeta queda en solo cuotas", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion()] });
    expect(tarjetasDe(flow, "2026-11")).toBe(tarjetasDe(sinSuscripciones, "2026-11"));
    expect(mesDe(flow, "2026-11")?.suscripciones).toBe(5_000);
    expect(mesDe(flow, "2026-11")?.egresos).toBe((mesDe(sinSuscripciones, "2026-11")?.egresos ?? 0) + 5_000);
    expect(mesDe(flow, "2026-11")?.estimados).toContain(estimadoTarjeta("Visa Signature"));
    expect(mesDe(flow, "2026-11")?.estimados).toContain(ESTIMADO_SUSCRIPCIONES);
    expect(ESTIMADO_SUSCRIPCIONES).toBe("Suscripciones (último cobro)");
  });

  it("sin suscripciones la columna queda en 0 y no hay nota", () => {
    expect(mesDe(sinSuscripciones, "2026-11")?.suscripciones).toBe(0);
    expect(mesDe(sinSuscripciones, "2026-11")?.estimados).not.toContain(ESTIMADO_SUSCRIPCIONES);
  });

  it("no toca el mes que ya tiene el resumen real de esa tarjeta", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion()] });
    expect(mesDe(flow, "2026-10")).toEqual(mesDe(sinSuscripciones, "2026-10"));
  });

  it("en el mes en curso suma la de la tarjeta que todavía no tiene resumen", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion({ issuer: "icbc", proximoCobro: "2026-09-12" })] });
    expect(mesDe(flow, "2026-10")?.suscripciones).toBe(5_000);
    expect(tarjetasDe(flow, "2026-10")).toBe(tarjetasDe(sinSuscripciones, "2026-10"));
    expect(mesDe(flow, "2026-10")?.estimados).toContain(ESTIMADO_SUSCRIPCIONES);
  });

  it("no suma una suscripción a la tarjeta de otro emisor ni a un emisor sin tarjeta", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion({ issuer: "otra" })] });
    expect(flow).toEqual(sinSuscripciones);
  });

  it("no toca los meses cerrados", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion({ proximoCobro: "2026-08-09" })] });
    expect(mesDe(flow, "2026-09")).toEqual(mesDe(sinSuscripciones, "2026-09"));
  });

  it("pasa los dólares a pesos con la cotización de hoy", () => {
    const flow = buildCashFlow({ ...ejemplo(), subscriptions: [suscripcion({ moneda: "USD", monto: 10 })] });
    expect(mesDe(flow, "2026-11")?.suscripciones).toBe(10 * 1_450);
  });

  it("sin cotización no suma los dólares y lista el faltante una sola vez", () => {
    const base = { ...ejemplo(), usdRates: [] };
    const flow = buildCashFlow({
      ...base,
      subscriptions: [suscripcion({ moneda: "USD", monto: 10 }), suscripcion({ moneda: "USD", monto: 7 }), suscripcion()],
    });
    expect(mesDe(flow, "2026-11")?.suscripciones).toBe(5_000);
    expect(tarjetasDe(flow, "2026-11")).toBe(tarjetasDe(buildCashFlow(base), "2026-11"));
    expect(mesDe(flow, "2026-11")?.faltantes).toEqual([FALTA_COTIZACION]);
  });
});

describe("buildCashFlow: suscripciones de los resúmenes", () => {
  const conSuscripciones = (closingDate: string, suscripcionesArs: number, suscripcionesUsd = 0): CashFlowInput => {
    const base = ejemplo();
    return {
      ...base,
      statements: base.statements.map((item) => (
        item.issuer === "visa_signature" && item.closingDate === closingDate ? { ...item, suscripcionesArs, suscripcionesUsd } : item
      )),
    };
  };
  const sinSuscripciones = buildCashFlow(ejemplo());

  it("en un mes cerrado las separa de Tarjetas, con los dólares al oficial del vencimiento, y los egresos no cambian", () => {
    const flow = buildCashFlow(conSuscripciones("2026-09-03", 8_000, 5));
    expect(mesDe(flow, "2026-09")).toMatchObject({
      estado: "completo", tarjetas: 563_000, suscripciones: 8_000 + 5 * 1_400, egresos: 1_028_000, margen: 72_000,
    });
  });

  it("sin cotización separa solo los pesos", () => {
    const flow = buildCashFlow({ ...conSuscripciones("2026-09-03", 8_000, 5), usdRates: [] });
    expect(mesDe(flow, "2026-09")).toMatchObject({ tarjetas: 542_000, suscripciones: 8_000, egresos: 1_000_000 });
  });

  it("en el mes en curso separa las del resumen ya emitido sin agregar la nota de estimado", () => {
    const flow = buildCashFlow(conSuscripciones("2026-10-02", 6_000));
    const antes = mesDe(sinSuscripciones, "2026-10");
    expect(mesDe(flow, "2026-10")).toMatchObject({
      tarjetas: (antes?.tarjetas ?? 0) - 6_000, suscripciones: 6_000, egresos: antes?.egresos,
    });
    expect(mesDe(flow, "2026-10")?.estimados).not.toContain(ESTIMADO_SUSCRIPCIONES);
  });
});

describe("servicesByStatement", () => {
  it("suma los cargos de cada resumen", () => {
    expect(servicesByStatement([
      { statementId: "a", amount: 10_000 }, { statementId: "a", amount: 5_000 }, { statementId: "b", amount: 7_000 },
    ])).toEqual(new Map([["a", 15_000], ["b", 7_000]]));
  });
});

describe("statementServicesArs", () => {
  const base = { saldoArs: 100_000, saldoUsd: 0, suscripcionesArs: 0, suscripcionesUsd: 0, serviciosArs: 20_000 };

  it("separa los servicios del resumen", () => {
    expect(statementServicesArs(base, null)).toBe(20_000);
  });

  it("no pasa de lo que queda después de las suscripciones", () => {
    expect(statementServicesArs({ ...base, saldoArs: 12_000, suscripcionesArs: 5_000, serviciosArs: 10_000 }, null)).toBe(7_000);
  });

  it("con saldo negativo no separa nada", () => {
    expect(statementServicesArs({ ...base, saldoArs: -1_000 }, null)).toBe(0);
  });

  it("no pasa del monto del resumen con dólares negativos", () => {
    expect(statementServicesArs({ ...base, saldoArs: 30_000, saldoUsd: -10, serviciosArs: 25_000 }, 1_000)).toBe(20_000);
  });
});

describe("cardServicePayments", () => {
  const servicio: CashFlowCardService = { issuer: "visa_signature", monto: 20_000, ultimoCargo: "2026-09-20" };

  it("proyecta un cargo por mes desde el siguiente al último, con la inflación compuesta", () => {
    expect(cardServicePayments(visaCard, servicio, "2027-01", 0.02)).toEqual([
      { mes: "2026-11", monto: 20_000 * 1.02 },
      { mes: "2026-12", monto: 20_000 * 1.02 ** 2 },
      { mes: "2027-01", monto: 20_000 * 1.02 ** 3 },
    ]);
  });

  it("con un último cargo viejo arranca después del cierre y cuenta los meses desde el cargo", () => {
    const pagos = cardServicePayments(visaCard, { ...servicio, ultimoCargo: "2026-06-20" }, "2026-12", 0.02);
    expect(pagos.map(({ mes }) => mes)).toEqual(["2026-11", "2026-12"]);
    expect(pagos[0].monto).toBeCloseTo(20_000 * 1.02 ** 4);
  });
});

describe("buildCashFlow: servicios de tarjeta", () => {
  const sinServicios = buildCashFlow(ejemplo());
  const conResumen = (closingDate: string, cambios: Partial<CashFlowStatement>): CashFlowInput => {
    const base = ejemplo();
    return {
      ...base,
      statements: base.statements.map((item) => (
        item.issuer === "visa_signature" && item.closingDate === closingDate ? { ...item, ...cambios } : item
      )),
    };
  };
  const gasco: CashFlowCardService = { issuer: "visa_signature", monto: 20_000, ultimoCargo: "2026-09-20" };

  it("un mes cerrado pasa el cargo de Tarjetas a Servicios y los egresos no cambian", () => {
    const flow = buildCashFlow(conResumen("2026-09-03", { serviciosArs: 20_000 }));
    const antes = mesDe(sinServicios, "2026-09");
    expect(mesDe(flow, "2026-09")).toMatchObject({
      tarjetas: (antes?.tarjetas ?? 0) - 20_000, servicios: (antes?.servicios ?? 0) + 20_000, egresos: antes?.egresos,
    });
  });

  it("con suscripciones y servicios en el mismo resumen la parte de Tarjetas no queda negativa", () => {
    const flow = buildCashFlow(conResumen("2026-09-03", {
      saldoArs: 10_000, saldoUsd: 0, suscripcionesArs: 6_000, serviciosArs: 8_000,
    }));
    expect(mesDe(flow, "2026-09")).toMatchObject({ tarjetas: 100_000, suscripciones: 6_000, servicios: 4_000 });
  });

  it("un mes estimado proyecta el servicio en su tarjeta y suma la nota", () => {
    const flow = buildCashFlow({ ...ejemplo(), cardServices: [gasco] });
    expect(mesDe(flow, "2026-11")?.servicios).toBe((mesDe(sinServicios, "2026-11")?.servicios ?? 0) + 20_000);
    expect(mesDe(flow, "2026-11")?.tarjetas).toBe(mesDe(sinServicios, "2026-11")?.tarjetas);
    expect(mesDe(flow, "2026-11")?.estimados).toContain(estimadoServicios(0));
  });

  it("no suma la proyección en el mes que ya tiene el resumen real de esa tarjeta", () => {
    const flow = buildCashFlow({ ...ejemplo(), cardServices: [gasco] });
    expect(mesDe(flow, "2026-10")).toEqual(mesDe(sinServicios, "2026-10"));
  });

  it("con solo la parte de un resumen real no aparece la nota de servicios", () => {
    const flow = buildCashFlow(conResumen("2026-10-02", { serviciosArs: 6_000 }));
    expect(mesDe(flow, "2026-10")?.servicios).toBe(6_000);
    expect(mesDe(flow, "2026-10")?.estimados).not.toContain(estimadoServicios(0));
  });
});

describe("autoChargesByStatement", () => {
  const coupons = [
    { fecha: "2026-11-11", cuotaNro: 26, monto: 150_000.25 },
    { fecha: "2026-10-13", cuotaNro: 25, monto: 210_000.75 },
  ];

  it("suma por resumen los cargos iguales a una cuota del auto en los 60 días antes de su vencimiento", () => {
    expect(autoChargesByStatement([
      { statementId: "nov", amount: 150_000.25, date: "2026-10-21" },
      { statementId: "oct", amount: 210_000.75, date: "2026-09-27" },
      { statementId: "oct", amount: 1_000, date: "2026-09-28" },
    ], coupons)).toEqual(new Map([["nov", 150_000.25], ["oct", 210_000.75]]));
  });

  it("no toma el mismo monto fuera de esa ventana", () => {
    expect(autoChargesByStatement([
      { statementId: "antes", amount: 150_000.25, date: "2026-09-01" },
      { statementId: "despues", amount: 150_000.25, date: "2026-11-12" },
    ], coupons)).toEqual(new Map());
  });
});

describe("statementAutoArs", () => {
  const base = { saldoArs: 100_000, saldoUsd: 0, suscripcionesArs: 0, suscripcionesUsd: 0, serviciosArs: 0, autoArs: 40_000 };

  it("separa la cuota del auto del resumen", () => {
    expect(statementAutoArs(base, null)).toBe(40_000);
  });

  it("no pasa de lo que queda después de suscripciones y servicios", () => {
    expect(statementAutoArs({ ...base, saldoArs: 50_000, suscripcionesArs: 10_000, serviciosArs: 20_000 }, null)).toBe(20_000);
  });

  it("con saldo negativo no separa nada", () => {
    expect(statementAutoArs({ ...base, saldoArs: -1_000 }, null)).toBe(0);
  });
});

describe("buildCashFlow: cuota del auto pagada con tarjeta", () => {
  const conAuto = (autoArs: number): CashFlowInput => {
    const base = ejemplo();
    return {
      ...base,
      auto: { coupons: [{ fecha: "2026-09-10", cuotaNro: 20, monto: 150_000 }], cuotasTotales: null, aumentoMensual: 0 },
      statements: base.statements.map((item) => (
        item.issuer === "visa_signature" && item.closingDate === "2026-09-03" ? { ...item, autoArs } : item
      )),
    };
  };

  it("no la resta dos veces: sale de Tarjetas y queda solo en Auto", () => {
    const antes = mesDe(buildCashFlow(conAuto(0)), "2026-09");
    const despues = mesDe(buildCashFlow(conAuto(150_000)), "2026-09");
    expect(despues).toMatchObject({
      tarjetas: (antes?.tarjetas ?? 0) - 150_000,
      auto: 150_000,
      egresos: (antes?.egresos ?? 0) - 150_000,
    });
  });
});
