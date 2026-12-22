import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMarketHolidays, isClosingPrice, lastRuedaUpTo, ruedaOn } from "./marketCalendar.js";

const FERIADOS = new Set(["2026-12-08", "2026-12-25"]);

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubResponse = (response: Partial<Response>) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));

describe("fetchMarketHolidays", () => {
  it("saca los puentes turísticos, porque BYMA opera", async () => {
    stubResponse({
      ok: true,
      json: async () => [{ fecha: "2026-12-07", tipo: "puente" }, { fecha: "2026-12-08", tipo: "inamovible" }],
    });
    expect(await fetchMarketHolidays("2026")).toEqual(new Set(["2026-12-08"]));
  });

  it("sin respuesta útil devuelve null", async () => {
    stubResponse({ ok: false });
    expect(await fetchMarketHolidays("2026")).toBeNull();
    stubResponse({ ok: true, json: async () => [] });
    expect(await fetchMarketHolidays("2026")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));
    expect(await fetchMarketHolidays("2026")).toBeNull();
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

describe("lastRuedaUpTo", () => {
  it("retrocede hasta el último día con rueda", () => {
    expect(lastRuedaUpTo("2026-12-22", FERIADOS)).toBe("2026-12-22");
    expect(lastRuedaUpTo("2026-12-27", FERIADOS)).toBe("2026-12-24");
    expect(lastRuedaUpTo("2026-12-31", FERIADOS)).toBe("2026-12-30");
  });
});

describe("isClosingPrice", () => {
  const at = (time: string) => new Date(`2026-12-22T${time}:00-03:00`);

  it("los bonos cierran a las 17 y las acciones y los CEDEARs a las 18, con 20 minutos de margen", () => {
    expect(isClosingPrice("bonos", "2026-12-22", at("17:19"))).toBe(false);
    expect(isClosingPrice("bonos", "2026-12-22", at("17:20"))).toBe(true);
    expect(isClosingPrice("acciones", "2026-12-22", at("18:05"))).toBe(false);
    expect(isClosingPrice("cedears", "2026-12-22", at("18:20"))).toBe(true);
  });

  it("un precio de un día anterior es un cierre, y cripto no tiene cierre", () => {
    expect(isClosingPrice("acciones", "2026-12-21", at("09:00"))).toBe(true);
    expect(isClosingPrice("cripto", "2026-12-21", at("18:05"))).toBe(false);
  });
});
