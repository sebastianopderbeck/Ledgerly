import { describe, it, expect } from "vitest";
import type { MacroRefreshDTO } from "@ledgerly/shared";
import { refreshSummaryMessage } from "./macroRefreshSummary.js";

const dto = (overrides: Partial<MacroRefreshDTO> = {}): MacroRefreshDTO => ({
  series: { usdOficial: 232, usdMep: 230, uva: 232, tasa30: 221, rem12m: 21, inflacion: 19 },
  tipoCambio: {
    cupones: { updated: 12, skipped: 0 },
    auto: { updated: 8, skipped: 0 },
    sueldos: { updated: 6, skipped: 0 },
  },
  inversiones: { updated: 0, failed: 0 },
  ...overrides,
});

describe("refreshSummaryMessage", () => {
  it("resume los puntos de serie y los tipos de cambio actualizados", () => {
    expect(refreshSummaryMessage(dto())).toBe("Datos actualizados · 955 puntos de series · 26 tipos de cambio");
  });

  it("avisa qué series volvieron vacías", () => {
    const message = refreshSummaryMessage(dto({ series: { usdOficial: 232, usdMep: 0, uva: 0, tasa30: 0, rem12m: 0, inflacion: 19 } }));
    expect(message).toBe("Datos actualizados · 251 puntos de series · 26 tipos de cambio · sin datos: MEP, UVA, tasa, REM");
  });

  it("avisa cuántos documentos quedaron sin cotización", () => {
    const message = refreshSummaryMessage(dto({
      tipoCambio: {
        cupones: { updated: 12, skipped: 1 },
        auto: { updated: 8, skipped: 0 },
        sueldos: { updated: 6, skipped: 2 },
      },
    }));
    expect(message).toBe("Datos actualizados · 955 puntos de series · 26 tipos de cambio · 3 sin cotización");
  });

  it("suma las inversiones con y sin precio", () => {
    const message = refreshSummaryMessage(dto({ inversiones: { updated: 2, failed: 1 } }));
    expect(message).toContain("2 inversiones con precio");
    expect(message).toContain("1 inversión sin precio");
  });

  it("no menciona inversiones si no hubo ninguna", () => {
    expect(refreshSummaryMessage(dto())).not.toContain("inversi");
  });

  it("singulariza una inversión con precio", () => {
    expect(refreshSummaryMessage(dto({ inversiones: { updated: 1, failed: 0 } }))).toContain("1 inversión con precio");
  });

  it("no pluraliza de más cuando hay un solo punto o documento", () => {
    const message = refreshSummaryMessage(dto({
      series: { usdOficial: 1, usdMep: 0, uva: 0, tasa30: 0, rem12m: 0, inflacion: 0 },
      tipoCambio: {
        cupones: { updated: 1, skipped: 0 },
        auto: { updated: 0, skipped: 0 },
        sueldos: { updated: 0, skipped: 0 },
      },
    }));
    expect(message).toBe("Datos actualizados · 1 punto de series · 1 tipo de cambio · sin datos: MEP, UVA, tasa, REM, inflación");
  });
});
