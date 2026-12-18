import { describe, expect, it } from "vitest";
import { liveCloseDate } from "./liveCloseDate.js";

describe("liveCloseDate", () => {
  it("un día hábil desde las 11:00 es ese día", () => {
    expect(liveCloseDate(new Date("2026-12-17T14:00:00Z"))).toBe("2026-12-17");
  });

  it("un día hábil antes de las 11:00 es el día hábil anterior", () => {
    expect(liveCloseDate(new Date("2026-12-17T13:59:00Z"))).toBe("2026-12-16");
    expect(liveCloseDate(new Date("2026-12-21T10:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-21T03:30:00Z"))).toBe("2026-12-18");
  });

  it("sábado y domingo son el viernes", () => {
    expect(liveCloseDate(new Date("2026-12-19T13:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-19T18:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-20T10:00:00Z"))).toBe("2026-12-18");
  });

  it("la noche de Argentina que en UTC ya es el día siguiente", () => {
    expect(liveCloseDate(new Date("2026-12-19T01:30:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-17T02:30:00Z"))).toBe("2026-12-16");
  });
});
