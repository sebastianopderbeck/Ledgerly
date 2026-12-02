import { describe, expect, it } from "vitest";
import { argentinaDate, argentinaDayStart, isValidTimeZone, wallTimeToUtc } from "./zonedTime.js";

describe("zonedTime", () => {
  it("pasa la hora de pared de Shanghai a UTC", () => {
    expect(wallTimeToUtc("2026-06-03 08:00:00", "Asia/Shanghai").toISOString()).toBe("2026-06-03T00:00:00.000Z");
  });

  it("resuelve zonas con horario de verano", () => {
    expect(wallTimeToUtc("2026-07-01 12:00:00", "America/New_York").toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(wallTimeToUtc("2026-01-01 12:00:00", "America/New_York").toISOString()).toBe("2026-01-01T17:00:00.000Z");
  });

  it("una operación de la noche en China cae el año anterior en Argentina", () => {
    expect(argentinaDate(wallTimeToUtc("2027-01-01 05:00:00", "Asia/Shanghai"))).toBe("2026-12-31");
  });

  it("el día argentino empieza a las 03:00 UTC", () => {
    expect(argentinaDayStart("2026-01-01").toISOString()).toBe("2026-01-01T03:00:00.000Z");
  });

  it("valida nombres de zona horaria", () => {
    expect(isValidTimeZone("Asia/Shanghai")).toBe(true);
    expect(isValidTimeZone("Marte/Base")).toBe(false);
  });
});
