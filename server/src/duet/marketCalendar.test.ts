import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMarketHolidays, ruedaBefore, ruedaOn } from "./marketCalendar.js";

const FERIADOS = new Set(["2026-12-08", "2026-12-25"]);

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubYears = (years: Record<string, unknown>) => {
  const fetchMock = vi.fn(async (url: string) => {
    const body = years[url.slice(-4)];
    return { ok: body !== undefined, json: async () => body };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("fetchMarketHolidays", () => {
  it("saca los puentes turísticos, porque BYMA opera", async () => {
    const fetchMock = stubYears({ 2026: [{ fecha: "2026-12-07", tipo: "puente" }, { fecha: "2026-12-08", tipo: "inamovible" }] });
    expect(await fetchMarketHolidays("2026-12-22")).toEqual(new Set(["2026-12-08"]));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("en enero suma los del año anterior", async () => {
    stubYears({ 2026: [{ fecha: "2026-12-25" }], 2027: [{ fecha: "2027-01-01" }] });
    expect(await fetchMarketHolidays("2027-01-04")).toEqual(new Set(["2026-12-25", "2027-01-01"]));
  });

  it("si falta algún año devuelve null", async () => {
    stubYears({ 2026: [{ fecha: "2026-12-25" }] });
    expect(await fetchMarketHolidays("2027-01-04")).toBeNull();
    stubYears({ 2026: [] });
    expect(await fetchMarketHolidays("2026-12-22")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));
    expect(await fetchMarketHolidays("2026-12-22")).toBeNull();
  });
});

describe("ruedaOn", () => {
  it("no hay rueda en feriados, fines de semana ni el 31 de diciembre", () => {
    expect(["2026-12-08", "2026-12-19", "2026-12-20", "2026-12-31"].map((fecha) => ruedaOn(fecha, FERIADOS)))
      .toEqual(["no", "no", "no", "no"]);
  });

  it("un día hábil hay rueda, y sin calendario queda sin confirmar", () => {
    expect(ruedaOn("2026-12-22", FERIADOS)).toBe("si");
    expect(ruedaOn("2026-12-22", null)).toBe("sin-confirmar");
  });
});

describe("ruedaBefore", () => {
  it("da la última rueda completa antes de ese día", () => {
    expect(ruedaBefore("2026-12-22", FERIADOS)).toBe("2026-12-21");
    expect(ruedaBefore("2026-12-21", FERIADOS)).toBe("2026-12-18");
    expect(ruedaBefore("2026-12-09", FERIADOS)).toBe("2026-12-07");
    expect(ruedaBefore("2026-12-28", FERIADOS)).toBe("2026-12-24");
  });

  it("cada día con rueda cuenta una rueda distinta", () => {
    const dias = ["2026-12-04", "2026-12-07", "2026-12-09", "2026-12-23", "2026-12-24", "2026-12-28"];
    const ruedas = dias.map((dia) => ruedaBefore(dia, FERIADOS));
    expect(new Set(ruedas).size).toBe(dias.length);
  });
});
