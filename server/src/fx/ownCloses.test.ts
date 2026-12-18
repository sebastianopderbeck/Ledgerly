import { describe, expect, it } from "vitest";
import { withDb } from "../testing/withDb.js";
import { InstrumentCloseModel } from "../db/models.js";
import { readOwnCloses, saveOwnClose } from "./ownCloses.js";

withDb();

describe("cierres propios", () => {
  it("saveOwnClose pisa la misma fecha", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 105 });
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 98 });
    expect(await readOwnCloses("cedears", "TSM")).toEqual([
      { fecha: "2026-12-16", cierre: 98 }, { fecha: "2026-12-17", cierre: 105 },
    ]);
    expect(await InstrumentCloseModel.countDocuments()).toBe(2);
  });

  it("readOwnCloses solo trae esa fuente y ese ticker", async () => {
    await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
    await saveOwnClose("cedears", "NU", { fecha: "2026-12-17", cierre: 50 });
    await saveOwnClose("acciones", "TSM", { fecha: "2026-12-17", cierre: 70 });
    expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 100 }]);
  });
});
