import { Types } from "mongoose";
import { describe, it, expect, vi } from "vitest";

vi.mock("./backfillMacro.js", () => ({ backfillMacro: vi.fn() }));
vi.mock("./refreshRates.js", () => ({ refreshAllRates: vi.fn() }));

import { backfillMacro } from "./backfillMacro.js";
import { refreshAllRates } from "./refreshRates.js";
import { refreshMacroData } from "./refreshMacroData.js";

const USER_ID = new Types.ObjectId();

const mockedMacro = vi.mocked(backfillMacro);
const mockedRates = vi.mocked(refreshAllRates);

describe("refreshMacroData", () => {
  it("combina las series macro con el refresco de tipos de cambio", async () => {
    mockedMacro.mockResolvedValue({ usd_oficial: 232, usd_mep: 230, uva: 232, tasa30: 221, rem_12m: 21, inflacion: 19 });
    mockedRates.mockResolvedValue({
      cupones: { updated: 12, skipped: 1 },
      auto: { updated: 8, skipped: 0 },
      sueldos: { updated: 6, skipped: 0 },
    });

    expect(await refreshMacroData(USER_ID)).toEqual({
      series: { usdOficial: 232, usdMep: 230, uva: 232, tasa30: 221, rem12m: 21, inflacion: 19 },
      tipoCambio: {
        cupones: { updated: 12, skipped: 1 },
        auto: { updated: 8, skipped: 0 },
        sueldos: { updated: 6, skipped: 0 },
      },
    });
  });

  it("trae las series antes de refrescar los tipos de cambio", async () => {
    const order: string[] = [];
    mockedMacro.mockImplementation(async () => {
      order.push("series");
      return { usd_oficial: 0, usd_mep: 0, uva: 0, tasa30: 0, rem_12m: 0, inflacion: 0 };
    });
    mockedRates.mockImplementation(async () => {
      order.push("tipoCambio");
      return { cupones: { updated: 0, skipped: 0 }, auto: { updated: 0, skipped: 0 }, sueldos: { updated: 0, skipped: 0 } };
    });

    await refreshMacroData(USER_ID);

    expect(order).toEqual(["series", "tipoCambio"]);
    expect(mockedRates).toHaveBeenCalledWith(USER_ID);
  });
});
