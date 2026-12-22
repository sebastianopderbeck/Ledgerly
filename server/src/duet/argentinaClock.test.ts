import { describe, expect, it } from "vitest";
import { argentinaIso, argentinaTime, minutesOf } from "./argentinaClock.js";

describe("argentinaClock", () => {
  it("da la hora y el instante en hora de Argentina", () => {
    const at = new Date("2026-12-22T21:05:09Z");
    expect(argentinaTime(at)).toBe("18:05");
    expect(argentinaIso(at)).toBe("2026-12-22T18:05:09-03:00");
  });

  it("cruza la medianoche UTC sin cambiar el día", () => {
    expect(argentinaIso(new Date("2026-12-23T02:59:00Z"))).toBe("2026-12-22T23:59:00-03:00");
  });

  it("pasa una hora a minutos", () => {
    expect(minutesOf("18:05")).toBe(1085);
  });
});
