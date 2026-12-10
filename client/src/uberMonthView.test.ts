import { describe, it, expect, vi, afterEach } from "vitest";
import { formatMoney } from "./format.js";
import { statement } from "./testing/vencimientosFixtures.js";
import { uberMonth, uberTx } from "./testing/uberFixtures.js";
import { uberMonthView } from "./uberMonthView.js";
import { uberMovements, type UberMonth } from "./uberTrips.js";

const money = (value: number): string => formatMoney(value, "ARS");

const months = [
  uberMonth("2026-06", 20_000, { trips: 2 }),
  uberMonth("2026-07", 10_000, { trips: 1 }),
  uberMonth("2026-08", 30_000, { trips: 3 }),
  uberMonth("2026-09", 24_000, { trips: 3 }),
  uberMonth("2026-10", 6_000, { trips: 1, partial: true }),
];

const statements = [
  statement({ id: "icbc-09", issuer: "icbc", closingDate: "2026-09-21", dueDate: "2026-10-05" }),
  statement({ id: "icbc-10", issuer: "icbc", closingDate: "2026-10-26", dueDate: "2026-11-09" }),
  statement({ id: "icbc-11", issuer: "icbc", closingDate: "2026-11-23", dueDate: null }),
];

const movements = uberMovements([
  uberTx({ id: "s1", date: "2026-09-02", amount: 8_000, merchant: "UBER *TRIP" }),
  uberTx({ id: "s2", date: "2026-09-15", amount: 5_000 }),
  uberTx({ id: "s3", date: "2026-09-28", amount: 11_000, statementId: "icbc-10" }),
  uberTx({ id: "o1", date: "2026-10-06", amount: 6_000, statementId: "icbc-11" }),
]);

const view = (selected: string, list: UberMonth[] = months) => uberMonthView({ months: list, movements, statements, selected });

describe("uberMonthView", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("si hubo viajes antes del primer mes que se muestra no dice que es el primero", () => {
    expect(view("2026-10", [uberMonth("2026-10", 6_000)]).kpis.totalSub).toBe("sin mes anterior para comparar");
  });

  it("con dos meses parciales seguidos promedia los últimos 3 completos", () => {
    const list = [...months.slice(0, 3), uberMonth("2026-09", 24_000, { partial: true }), uberMonth("2026-10", 6_000, { partial: true })];
    expect(view("2026-10", list).kpis).toMatchObject({ baselineLabel: "Promedio 3 meses", baseline: 20_000 });
  });

  it("un mes sin viajes avisa que no hubo", () => {
    expect(view("2026-07").emptyMessage).toBe("No hubo viajes en julio.");
    expect(view("2026-09").emptyMessage).toBeNull();
  });

  it("un mes parcial sin viajes avisa que todavía no hay", () => {
    const list = [...months.slice(0, 4), uberMonth("2026-11", 0, { trips: 0, tripsAmount: 0, partial: true })];
    expect(view("2026-11", list).emptyMessage).toBe("Todavía no hay viajes en noviembre.");
  });

  it("el nombre del mes no depende de cómo formatea Intl", () => {
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function otherFormat() {
      return { format: () => "2026 sept." } as unknown as Intl.DateTimeFormat;
    });
    expect(view("2026-09").kpis.monthLabel).toBe("Septiembre");
  });

  it("un mes completo compara contra el anterior y contra el promedio", () => {
    expect(view("2026-09").kpis).toEqual({
      monthLabel: "Septiembre",
      total: 24_000,
      totalSub: "▼ 20% vs agosto",
      baselineLabel: "Promedio 3 meses",
      baseline: 20_000,
      baselineSub: "septiembre 20% arriba",
      trips: 3,
      tripsSub: `${money(8_000)} por viaje`,
      yearTotal: 84_000,
      yearSub: "9 viajes",
    });
  });

  it("agrupa los viajes del mes por el resumen en que se cobran", () => {
    const result = view("2026-09");
    expect(result.groups).toEqual([
      {
        key: "icbc-09",
        title: "Resumen ICBC · vence 05/10/2026",
        subtotal: 13_000,
        rows: [
          { id: "s1", dayLabel: "Mié 2 sep", description: "UBER *TRIP", amount: 8_000 },
          { id: "s2", dayLabel: "Mar 15 sep", description: "UBER", amount: 5_000 },
        ],
      },
      {
        key: "icbc-10",
        title: "Resumen ICBC · vence 09/11/2026",
        subtotal: 11_000,
        rows: [{ id: "s3", dayLabel: "Lun 28 sep", description: "UBER", amount: 11_000 }],
      },
    ]);
    expect(result.listTitle).toBe("Viajes de septiembre");
    expect(result.listCount).toBe("3 viajes");
  });

  it("un resumen sin vencimiento se titula con el cierre", () => {
    expect(view("2026-10").groups.map(({ title }) => title)).toEqual(["Resumen ICBC · cierra 23/11/2026"]);
  });

  it("un mes parcial no compara pero muestra el promedio de los meses completos", () => {
    const { partial, kpis } = view("2026-10");
    expect(partial).toBe(true);
    expect(kpis.totalSub).toBe("parcial");
    expect(kpis.baseline).toBe((10_000 + 30_000 + 24_000) / 3);
    expect(kpis.baselineSub).toBe("meses completos anteriores");
  });

  it("el primer mes no tiene con qué comparar", () => {
    expect(view("2026-06").kpis).toMatchObject({
      totalSub: "primer mes con viajes",
      baseline: null,
      baselineLabel: "Promedio 3 meses",
      baselineSub: "sin meses anteriores para comparar",
    });
  });

  it("si el mes anterior está en cero no hay porcentaje", () => {
    const list = [uberMonth("2026-07", 10_000), uberMonth("2026-08", 0, { trips: 0 }), uberMonth("2026-09", 24_000, { trips: 3 })];
    expect(view("2026-09", list).kpis).toMatchObject({ totalSub: "sin viajes en agosto", baselineLabel: "Promedio 2 meses" });
  });

  it("un mes igual al anterior lo dice", () => {
    const list = [uberMonth("2026-08", 24_000), uberMonth("2026-09", 24_000)];
    expect(view("2026-09", list).kpis).toMatchObject({
      totalSub: "igual que agosto",
      baselineLabel: "Promedio 1 mes",
      baselineSub: "septiembre igual al promedio",
    });
  });

  it("si sube lo marca para arriba", () => {
    const list = [uberMonth("2026-07", 20_000), uberMonth("2026-08", 25_000)];
    expect(view("2026-08", list).kpis.totalSub).toBe("▲ 25% vs julio");
  });

  it("después de un mes con solo devoluciones no da vuelta la comparación", () => {
    const list = [uberMonth("2026-08", -3_000, { trips: 0, tripsAmount: 0 }), uberMonth("2026-09", 6_000)];
    expect(view("2026-09", list).kpis).toMatchObject({
      totalSub: "sin viajes en agosto",
      baselineSub: "sin gasto en los meses anteriores",
    });
  });

  it("después de un mes con más devoluciones que viajes no da vuelta la comparación", () => {
    const list = [uberMonth("2026-08", -1_000, { trips: 1, tripsAmount: 2_000 }), uberMonth("2026-09", 6_000)];
    expect(view("2026-09", list).kpis.totalSub).toBe("sin gasto en agosto");
  });

  it("enero compara contra diciembre y el año vuelve a empezar", () => {
    const list = [uberMonth("2026-11", 10_000), uberMonth("2026-12", 20_000), uberMonth("2027-01", 15_000)];
    expect(view("2027-01", list).kpis).toMatchObject({ totalSub: "▼ 25% vs diciembre", yearTotal: 15_000, yearSub: "1 viaje" });
  });

  it("un mes con solo una devolución no divide por cero", () => {
    const refund = uberMovements([
      uberTx({ id: "dev", date: "2026-11-04", amount: 3_000, direction: "credit", type: "refund", statementId: "icbc-11" }),
    ]);
    const list = [uberMonth("2026-10", 6_000), uberMonth("2026-11", -3_000, { trips: 0, tripsAmount: 0 })];
    const result = uberMonthView({ months: list, movements: refund, statements, selected: "2026-11" });
    expect(result.kpis).toMatchObject({ trips: 0, tripsSub: "sin viajes" });
    expect(result.listCount).toBe("0 viajes");
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].subtotal).toBe(-3_000);
    expect(result.groups[0].rows.map(({ amount }) => amount)).toEqual([-3_000]);
  });
});
