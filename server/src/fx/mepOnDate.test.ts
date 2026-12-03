import { describe, it, expect, vi } from "vitest";
import { createMepResolver, MEP_FRESHNESS_DAYS, mepOnDates } from "./mepOnDate.js";

const serie = [{ fecha: "2026-11-25", valor: 1600 }, { fecha: "2026-11-28", valor: 1650 }];

describe("createMepResolver", () => {
  it("usa la serie si el último punto está a 3 días o menos", async () => {
    const fetchRate = vi.fn();
    const mep = createMepResolver(serie, fetchRate);
    expect(MEP_FRESHNESS_DAYS).toBe(3);
    expect(await mep("2026-12-01")).toEqual({ fecha: "2026-11-28", valor: 1650 });
    expect(await mep("2026-11-26")).toEqual({ fecha: "2026-11-25", valor: 1600 });
    expect(fetchRate).not.toHaveBeenCalled();
  });

  it("si la serie está vieja o no llega, pide en vivo una sola vez por fecha", async () => {
    const fetchRate = vi.fn().mockResolvedValue(1700);
    const mep = createMepResolver(serie, fetchRate);
    expect(await mep("2026-12-05")).toEqual({ fecha: "2026-12-05", valor: 1700 });
    await mep("2026-12-05");
    expect(await mep("2024-12-31")).toEqual({ fecha: "2024-12-31", valor: 1700 });
    expect(fetchRate).toHaveBeenCalledTimes(2);
  });

  it("sin serie ni respuesta devuelve null", async () => {
    expect(await createMepResolver([], vi.fn().mockResolvedValue(null))("2026-12-01")).toBeNull();
  });
});

describe("mepOnDates", () => {
  it("arma el MEP de cada fecha y deja afuera las que no tienen cotización", async () => {
    const resolve = createMepResolver(serie, vi.fn().mockResolvedValue(null));
    const mep = await mepOnDates(resolve, ["2026-11-26", "2026-12-01", "2026-12-20"]);
    expect([...mep.entries()]).toEqual([["2026-11-26", 1600], ["2026-12-01", 1650]]);
  });
});
