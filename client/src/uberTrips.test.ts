import { describe, it, expect } from "vitest";
import { addMonths } from "./isoDate.js";
import { statement } from "./testing/vencimientosFixtures.js";
import { uberMonth, uberTx } from "./testing/uberFixtures.js";
import {
  UBER_TRANSACTIONS_QUERY, defaultUberMonth, uberSelectedMonth, isRideName, uberBarWindow, uberCompleteRange, uberMonths, uberMovements,
} from "./uberTrips.js";

describe("isRideName", () => {
  it.each(["UBER", "UBER *TRIP", "DLO*UBER", "uber trip", "UBER *TRIP HELP.UBER.COM", "UBR* PENDING.UBER.COM", "DLO*UBR PENDING"])("%s es Uber", (name) =>
    expect(isRideName(name)).toBe(true));

  it.each(["DIDI", "DiDi", "DLO*DIDI", "PAYU*AR*DIDI"])("%s es Didi", (name) => expect(isRideName(name)).toBe(true));

  it.each(["CABIFY", "CABIFY AR 1234ABCD", "cabify ar 5678efgh"])("%s es Cabify", (name) => expect(isRideName(name)).toBe(true));

  it.each(["UBER EATS", "UBER *EATS", "UBER ONE", "UBER CASH", "TUBERIAS DEL SUR", "SUBERO", "UBER *EATS HELP.UBER.COM", "UBER *ONE HELP.UBER.COM"])("%s no es un viaje", (name) =>
    expect(isRideName(name)).toBe(false));

  it.each(["DIDI FOOD", "DLO*DIDI FOOD", "MEDIDINA", "CABIFYX", "SUBRAYADO"])("%s no es un viaje", (name) =>
    expect(isRideName(name)).toBe(false));
});

describe("UBER_TRANSACTIONS_QUERY", () => {
  it("busca las tres apps en pesos", () => {
    expect(UBER_TRANSACTIONS_QUERY).toEqual({ search: ["uber", "ubr", "didi", "cabify"], currency: "ARS" });
  });
});

describe("uberMovements", () => {
  it("deja los viajes y las devoluciones en pesos, ordenados por fecha", () => {
    const txs = [
      uberTx({ id: "b", date: "2026-09-15", amount: 5_000 }),
      uberTx({ id: "a", date: "2026-09-02", amount: 8_000, merchant: "UBER *TRIP" }),
      uberTx({ id: "didi", date: "2026-09-08", amount: 6_000, merchant: "DIDI" }),
      uberTx({ id: "cabify", date: "2026-09-09", amount: 4_000, merchant: "CABIFY AR 1234ABCD" }),
      uberTx({ id: "eats", date: "2026-09-03", amount: 9_000, merchant: "UBER EATS" }),
      uberTx({ id: "tub", date: "2026-09-04", amount: 7_000, merchant: "TUBERIAS DEL SUR" }),
      uberTx({ id: "usd", date: "2026-09-05", amount: 20, currency: "USD" }),
      uberTx({ id: "tax", date: "2026-09-06", amount: 300, type: "tax" }),
      uberTx({ id: "dev", date: "2026-09-20", amount: 2_000, direction: "credit", type: "refund" }),
    ];
    expect(uberMovements(txs).map(({ id, isRefund, month }) => ({ id, isRefund, month }))).toEqual([
      { id: "a", isRefund: false, month: "2026-09" },
      { id: "didi", isRefund: false, month: "2026-09" },
      { id: "cabify", isRefund: false, month: "2026-09" },
      { id: "b", isRefund: false, month: "2026-09" },
      { id: "dev", isRefund: true, month: "2026-09" },
    ]);
  });
});

describe("uberCompleteRange", () => {
  const icbc = ["2026-07-24", "2026-08-24", "2026-09-21", "2026-10-26"].map((closingDate, index) =>
    statement({ id: `icbc-${index}`, issuer: "icbc", closingDate, dueDate: null }));
  const visaLate = statement({ id: "visa-0", issuer: "visa_signature", closingDate: "2026-08-31", dueDate: null });

  it("solo con la tarjeta de los viajes", () => {
    const movements = uberMovements([uberTx({ id: "a", date: "2026-10-02", amount: 1_000 })]);
    expect(uberCompleteRange(movements, [...icbc, visaLate])).toEqual({ desde: "2026-07", hasta: "2026-09" });
  });

  it("una tarjeta con viajes en los últimos 3 meses también cuenta", () => {
    const movements = uberMovements([
      uberTx({ id: "a", date: "2026-10-02", amount: 1_000 }),
      uberTx({ id: "v", date: "2026-08-10", amount: 1_000, issuer: "visa_signature", statementId: "visa-0" }),
    ]);
    expect(uberCompleteRange(movements, [...icbc, visaLate])?.hasta).toBe("2026-08");
  });

  it("una tarjeta usada hace más de 3 meses no cuenta", () => {
    const movements = uberMovements([
      uberTx({ id: "a", date: "2026-10-02", amount: 1_000 }),
      uberTx({ id: "v", date: "2026-07-10", amount: 1_000, issuer: "visa_signature", statementId: "visa-0" }),
    ]);
    expect(uberCompleteRange(movements, [...icbc, visaLate])?.hasta).toBe("2026-09");
  });

  it("sin movimientos no hay rango", () => {
    expect(uberCompleteRange([], icbc)).toBeNull();
  });
});

describe("uberMonths", () => {
  const movements = uberMovements([
    uberTx({ id: "may", date: "2026-05-28", amount: 9_000 }),
    uberTx({ id: "j1", date: "2026-06-10", amount: 5_000 }),
    uberTx({ id: "j2", date: "2026-06-20", amount: 7_000 }),
    uberTx({ id: "a1", date: "2026-08-03", amount: 4_000 }),
    uberTx({ id: "dev", date: "2026-08-05", amount: 1_000, direction: "credit", type: "refund" }),
    uberTx({ id: "s1", date: "2026-09-25", amount: 6_000 }),
  ]);

  it("va del primer mes completo al último viaje, con los meses en $ 0 y los parciales marcados", () => {
    expect(uberMonths(movements, { desde: "2026-06", hasta: "2026-08" })).toEqual([
      { month: "2026-06", total: 12_000, trips: 2, tripsAmount: 12_000, partial: false },
      { month: "2026-07", total: 0, trips: 0, tripsAmount: 0, partial: false },
      { month: "2026-08", total: 3_000, trips: 1, tripsAmount: 4_000, partial: false },
      { month: "2026-09", total: 6_000, trips: 1, tripsAmount: 6_000, partial: true },
    ]);
  });

  it("si los resúmenes empiezan antes del primer viaje, arranca en el mes del primer viaje", () => {
    const months = uberMonths(movements, { desde: "2026-03", hasta: "2026-08" });
    expect(months[0]).toEqual({ month: "2026-05", total: 9_000, trips: 1, tripsAmount: 9_000, partial: false });
  });

  it("sin ningún mes completo, todos los meses son parciales desde el primer viaje", () => {
    const months = uberMonths(movements, null);
    expect(months[0].month).toBe("2026-05");
    expect(months.every(({ partial }) => partial)).toBe(true);
  });

  it("si la cobertura empieza después del último viaje, los meses se ven como parciales", () => {
    const months = uberMonths(movements, { desde: "2026-10", hasta: "2026-10" });
    expect(months[0].month).toBe("2026-05");
    expect(months.at(-1)?.month).toBe("2026-09");
    expect(months.every(({ partial }) => partial)).toBe(true);
  });
});

describe("defaultUberMonth", () => {
  it("entra en el último mes completo", () =>
    expect(defaultUberMonth([uberMonth("2026-08", 1), uberMonth("2026-09", 1, { partial: true })])).toBe("2026-08"));

  it("sin meses completos entra en el último", () =>
    expect(defaultUberMonth([uberMonth("2026-08", 1, { partial: true }), uberMonth("2026-09", 1, { partial: true })])).toBe("2026-09"));

  it("sin meses no hay mes", () => expect(defaultUberMonth([])).toBeNull());
});

describe("uberSelectedMonth", () => {
  const months = [uberMonth("2026-08", 1), uberMonth("2026-09", 1), uberMonth("2026-10", 1, { partial: true })];

  it("respeta el mes elegido si se puede navegar", () => expect(uberSelectedMonth(months, "2026-10")).toBe("2026-10"));

  it("si el mes elegido ya no está, vuelve al mes de entrada", () => expect(uberSelectedMonth(months, "2026-05")).toBe("2026-09"));

  it("sin mes elegido entra en el de siempre", () => expect(uberSelectedMonth(months, null)).toBe("2026-09"));
});

describe("uberBarWindow", () => {
  const months = Array.from({ length: 14 }, (_, index) => uberMonth(addMonths("2025-09", index), 1_000, { partial: index === 13 }));

  it("muestra los últimos 12 meses con el elegido resaltado y el parcial tenue", () => {
    const bars = uberBarWindow(months, "2026-09");
    expect(bars.map(({ month }) => month)).toEqual(months.slice(2).map(({ month }) => month));
    expect(bars.find(({ month }) => month === "2026-09")?.tone).toBe("selected");
    expect(bars.at(-1)?.tone).toBe("partial");
    expect(bars[0].tone).toBe("normal");
  });

  it("elegir un mes dentro de la ventana no la mueve", () => {
    const long = Array.from({ length: 30 }, (_, index) => uberMonth(addMonths("2024-06", index), 1_000));
    const bars = uberBarWindow(long, long[2].month, long[10].month);
    expect(bars.map(({ month }) => month)).toEqual(long.slice(0, 11).map(({ month }) => month));
    expect(bars[2].tone).toBe("selected");
  });

  it("elegir un mes fuera de la ventana la vuelve a armar", () => {
    const long = Array.from({ length: 30 }, (_, index) => uberMonth(addMonths("2024-06", index), 1_000));
    const bars = uberBarWindow(long, long[25].month, long[10].month);
    expect(bars.map(({ month }) => month)).toEqual(long.slice(18).map(({ month }) => month));
  });

  it("si el elegido es más viejo, la ventana termina en él", () => {
    const bars = uberBarWindow(months, "2025-10");
    expect(bars.map(({ month }) => month)).toEqual(["2025-09", "2025-10"]);
  });
});
