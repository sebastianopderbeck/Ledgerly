import { describe, it, expect } from "vitest";
import { tradingDtoSchema, type TradeDTO, type TradingDTO } from "@ledgerly/shared";
import { formatPercent } from "./format.js";
import { TRADING } from "./testing/tradingFixtures.js";
import {
  TRADE_STATES, TRADING_COPY_NOTE, TRADING_EMPTY_TEXT, TRADING_FOOTNOTE, TRADING_INTRO, TRADING_RECENT_COUNT,
  showAllTradesLabel, tradeTitle, tradingBars, tradingInsight, tradingNoRowsText, tradingSubtitle, tradingVerdict,
  unknownRowsNote, tradingFootnote, visibleTrades, winRateSub, tradingKpis, amountTone, tradingBarsRange, splitTickLabel, tradingBarLabel, tradingBarsDomain, tradingShortStepLabel, barGoesDown, type TradingBar,
} from "./trading.js";

const YEAR_2026 = { kind: "years" as const, years: ["2026"] };

const withTrades = (trades: Partial<TradingDTO["trades"]>): TradingDTO => ({
  ...TRADING,
  trades: { ...TRADING.trades, ...trades },
});

const trade = (index: number): TradeDTO => ({
  id: `trade-${index}`, fecha: "2026-06-01", moneda: "BTC", lado: "long", estado: "ganado", resultado: index,
});

describe("TRADING", () => {
  it("cumple el esquema del DTO", () => {
    expect(() => tradingDtoSchema.parse(TRADING)).not.toThrow();
  });
});

describe("tradingVerdict", () => {
  it("dice que el trading sacó plata", () => {
    expect(tradingVerdict(YEAR_2026, -2468)).toEqual({ texto: "En 2026 el trading te sacó", monto: "2.468 USDT", tono: "error" });
  });

  it("dice que el trading dio plata en varios años", () => {
    expect(tradingVerdict({ kind: "years", years: ["2025", "2026"] }, 50)).toEqual({
      texto: "En 2025 y 2026 el trading te dio", monto: "50 USDT", tono: "success",
    });
  });

  it("escribe el período como en total", () => {
    expect(tradingVerdict({ kind: "all" }, -10).texto).toBe("En total el trading te sacó");
    expect(tradingVerdict({ kind: "all" }, 10).texto).toBe("En total el trading te dio");
  });

  it("dice igual cuando el resultado redondea a cero", () => {
    expect(tradingVerdict(YEAR_2026, 0.001)).toEqual({ texto: "En 2026 quedaste igual", monto: null, tono: "neutral" });
    expect(tradingVerdict({ kind: "all" }, 0).texto).toBe("En total quedaste igual");
  });
});

describe("tradingSubtitle", () => {
  it("resume lo que pusiste, sacaste y queda", () => {
    expect(tradingSubtitle(TRADING)).toBe("Pusiste 1.500 · Sacaste 1.435 · Queda 0 en el exchange");
  });

  it("empieza con el inicio cuando no es cero", () => {
    expect(tradingSubtitle({ ...TRADING, inicio: 20 }).startsWith("Empezaste con 20 · ")).toBe(true);
  });
});

describe("winRateSub", () => {
  it("da el porcentaje de ganados", () => {
    expect(winRateSub(9, 16)).toBe(formatPercent((9 / 16) * 100));
  });

  it("da un guion sin trades", () => {
    expect(winRateSub(0, 0)).toBe("—");
  });
});

describe("tradingBars", () => {
  const bar = (paso: string) => tradingBars(TRADING).find((item) => item.paso === paso);

  it("ordena los pasos y cuenta los trades", () => {
    expect(tradingBars(TRADING).map(({ paso }) => paso)).toEqual([
      "Copy trading (sin detalle)", "1 trade ganado", "1 trade perdido", "1 trade liquidado", "Comisiones", "Funding",
      "Regalos del exchange", "Resultado",
    ]);
  });

  it("omite los pasos que dan cero", () => {
    const sinCopy = tradingBars({ ...TRADING, componentes: { ...TRADING.componentes, copy: 0 } });
    expect(sinCopy[0].paso).toBe("1 trade ganado");
  });

  it("pluraliza las etiquetas de trades", () => {
    const labels = tradingBars(withTrades({ ganados: 9 })).map(({ paso }) => paso);
    expect(labels).toContain("9 trades ganados");
  });

  it("marca el copy aparte", () => {
    expect(bar("Copy trading (sin detalle)")).toEqual({
      paso: "Copy trading (sin detalle)", valor: 200, base: 0, positivo: 200, negativo: 0, tipo: "copy",
    });
  });

  it("arma una suba sobre cero", () => {
    expect(bar("1 trade ganado")).toMatchObject({ valor: 50, base: 200, positivo: 50, negativo: 0, tipo: "suma" });
  });

  it("parte la barra que cruza el cero", () => {
    expect(bar("1 trade liquidado")).toMatchObject({ base: 0, positivo: 230, negativo: -70, tipo: "resta" });
  });

  it("arma una baja bajo cero", () => {
    expect(bar("Comisiones")).toMatchObject({ base: -70, positivo: 0, negativo: -4, tipo: "resta" });
  });

  it("arma una suba que sigue bajo cero", () => {
    expect(bar("Regalos del exchange")).toMatchObject({ base: -65, positivo: 0, negativo: -10, tipo: "suma" });
  });

  it("cierra con el total desde cero", () => {
    expect(bar("Resultado")).toMatchObject({ base: 0, positivo: 0, negativo: -65, tipo: "total" });
  });
});

describe("TRADE_STATES", () => {
  it("define etiqueta, color y variante de cada estado", () => {
    expect(TRADE_STATES.get("ganado")).toEqual({ label: "Ganado", color: "success", variant: "outlined" });
    expect(TRADE_STATES.get("perdido")).toEqual({ label: "Perdido", color: "error", variant: "outlined" });
    expect(TRADE_STATES.get("liquidado")).toEqual({ label: "Liquidado", color: "error", variant: "filled" });
  });
});

describe("tradeTitle", () => {
  it("agrega el lado cuando lo hay", () => {
    expect(tradeTitle({ ...trade(1), moneda: "BTC", lado: "long" })).toBe("BTC long");
    expect(tradeTitle({ ...trade(1), moneda: "BTC", lado: "short" })).toBe("BTC short");
  });

  it("deja solo la moneda sin lado", () => {
    expect(tradeTitle({ ...trade(1), moneda: "BTC", lado: null })).toBe("BTC");
  });
});

describe("tradingInsight", () => {
  it("avisa cuando el peor trade borró lo ganado", () => {
    expect(tradingInsight(TRADING)).toBe(
      "Ganaste 1 de 3 trades, pero el peor (SOL, 09/06, −300) borró 6,0 veces lo que sumó el único ganado.",
    );
  });

  it("cuenta los ganados cuando son varios", () => {
    const dto: TradingDTO = {
      ...withTrades({
        total: 16, ganados: 9,
        peor: { id: "peor", fecha: "2026-03-05", moneda: "ETH", lado: "short", estado: "liquidado", resultado: -3000 },
      }),
      componentes: { ...TRADING.componentes, ganados: 1200 },
    };
    expect(tradingInsight(dto)).toBe(
      "Ganaste 9 de 16 trades, pero el peor (ETH, 05/03, −3.000) borró 2,5 veces lo que sumaron los 9 ganados.",
    );
  });

  it("no avisa si el peor perdió menos que lo ganado", () => {
    const dto: TradingDTO = { ...TRADING, componentes: { ...TRADING.componentes, ganados: 500 } };
    expect(tradingInsight(dto)).toBeNull();
  });

  it("no avisa sin ganados", () => {
    expect(tradingInsight(withTrades({ ganados: 0 }))).toBeNull();
  });

  it("no avisa sin peor trade", () => {
    expect(tradingInsight(withTrades({ peor: null }))).toBeNull();
  });
});

describe("visibleTrades", () => {
  const lista = Array.from({ length: 12 }, (_, index) => trade(index + 1));

  it("corta en los más nuevos si no está expandido", () => {
    expect(TRADING_RECENT_COUNT).toBe(8);
    expect(visibleTrades(lista, false)).toEqual(lista.slice(0, 8));
  });

  it("muestra todos si está expandido", () => {
    expect(visibleTrades(lista, true)).toEqual(lista);
  });
});

describe("tradingFootnote", () => {
  it("es la nota base cuando no hay movimientos desconocidos", () => {
    expect(tradingFootnote(TRADING)).toBe(TRADING_FOOTNOTE);
  });

  it("suma el aviso de los movimientos que no reconoce", () => {
    const dto: TradingDTO = { ...TRADING, avisos: { desconocidos: 3 } };
    expect(tradingFootnote(dto)).toBe(`${TRADING_FOOTNOTE} ${unknownRowsNote(3)}`);
  });
});

describe("textos", () => {
  it("rotula el botón de ver todos", () => {
    expect(showAllTradesLabel(16)).toBe("Ver los 16 trades");
  });

  it("explica el período sin filas", () => {
    expect(tradingNoRowsText({ kind: "years", years: ["2025"] })).toBe("Sin movimientos de trading en 2025.");
    expect(tradingNoRowsText({ kind: "all" })).toBe("Sin movimientos de trading en total.");
  });

  it("usa los textos de la spec", () => {
    expect(TRADING_INTRO).toBe("Si el trading te da o te saca plata, con lo que importaste del exchange.");
    expect(TRADING_EMPTY_TEXT).toBe(
      "Todavía no importaste movimientos de trading. Subí el export del exchange (el zip o todos los CSV juntos) en Importar.",
    );
    expect(TRADING_COPY_NOTE).toBe(
      "El copy trading suma en el resultado pero no aparece acá: el export no trae cada operación del copy.",
    );
    expect(TRADING_FOOTNOTE).toBe(
      "Montos en USDT. El copy trading se calcula como lo que falta para cerrar la cuenta: si todavía tenés plata en el copy, el resultado real es mejor. \"Queda\" es el saldo de las cuentas del export, sin posiciones abiertas.",
    );
    expect(unknownRowsNote(3)).toBe("Hay 3 movimientos que no reconozco; su monto quedó dentro del copy trading.");
  });
});

describe("tradingKpis", () => {
  it("arma los cuatro indicadores", () => {
    const kpis = tradingKpis(TRADING);
    expect(kpis.map(({ key }) => key)).toEqual(["trades", "ganados", "ganancia", "perdida"]);
    expect(kpis[0].format(kpis[0].value)).toBe("3");
    expect(kpis[1].format(kpis[1].value)).toBe("1 de 3");
    expect(kpis[1].sub).toBe(winRateSub(1, 3));
    expect(kpis[2].format(kpis[2].value)).toBe("+50");
    expect(kpis[3].format(kpis[3].value)).toBe("−160");
  });

  it("muestra un guion donde no hay promedio", () => {
    const kpis = tradingKpis(withTrades({ perdidaPromedio: null }));
    expect(kpis[3].format(kpis[3].value)).toBe("—");
    expect(kpis[3].sub).toBeUndefined();
  });
});

describe("amountTone", () => {
  it("colorea según el signo", () => {
    expect(amountTone(10)).toBe("success.main");
    expect(amountTone(-10)).toBe("error.main");
    expect(amountTone(0.001)).toBe("text.primary");
  });
});

describe("tradingBarsRange", () => {
  it("cubre el punto más bajo y el más alto del puente", () => {
    expect(tradingBarsRange(tradingBars(TRADING))).toEqual({ min: -75, max: 250 });
  });

  it("arranca en cero cuando todo suma", () => {
    const soloGanancias: TradingDTO = {
      ...TRADING,
      resultado: 70,
      componentes: { copy: 0, ganados: 50, perdidos: 0, liquidaciones: 0, comisiones: -5, funding: 0, regalos: 25 },
    };
    expect(tradingBarsRange(tradingBars(soloGanancias))).toEqual({ min: 0, max: 70 });
  });

  it("incluye el total negativo", () => {
    const perdiendo: TradingDTO = {
      ...TRADING,
      resultado: -300,
      componentes: { copy: 0, ganados: 0, perdidos: 0, liquidaciones: -300, comisiones: 0, funding: 0, regalos: 0 },
    };
    expect(tradingBarsRange(tradingBars(perdiendo))).toEqual({ min: -300, max: 0 });
  });
});

describe("splitTickLabel", () => {
  it("corta en el espacio más cercano al medio", () => {
    expect(splitTickLabel("Copy trading (sin detalle)")).toEqual(["Copy trading", "(sin detalle)"]);
    expect(splitTickLabel("9 trades ganados")).toEqual(["9 trades", "ganados"]);
    expect(splitTickLabel("Regalos del exchange")).toEqual(["Regalos del", "exchange"]);
  });

  it("deja en una línea las palabras sueltas", () => {
    expect(splitTickLabel("Comisiones")).toEqual(["Comisiones"]);
  });
});

describe("tradingBarLabel", () => {
  const label = (paso: string) => {
    const bar = tradingBars(TRADING).find((item) => item.paso === paso);
    if (!bar) throw new Error(paso);
    return tradingBarLabel(bar);
  };

  it("pone arriba el valor de las barras que suben", () => {
    expect(label("Copy trading (sin detalle)")).toEqual({ texto: "+200", valor: 200, lado: "arriba" });
    expect(label("1 trade ganado")).toEqual({ texto: "+50", valor: 250, lado: "arriba" });
  });

  it("pone abajo el valor de las barras que bajan", () => {
    expect(label("1 trade perdido")).toEqual({ texto: "−20", valor: 230, lado: "abajo" });
  });

  it("usa el punto más bajo de la barra que cruza el cero", () => {
    expect(label("1 trade liquidado")).toEqual({ texto: "−300", valor: -70, lado: "abajo" });
  });

  it("pone el total negativo debajo y el positivo arriba", () => {
    expect(label("Resultado")).toEqual({ texto: "−65", valor: -65, lado: "abajo" });
    const ganando = tradingBars({ ...TRADING, resultado: 40 }).at(-1);
    expect(ganando && tradingBarLabel(ganando)).toEqual({ texto: "+40", valor: 40, lado: "arriba" });
  });
});

describe("copy negativo", () => {
  const negativeCopy = (): TradingBar => {
    const bar = tradingBars({ ...TRADING, componentes: { ...TRADING.componentes, copy: -120 } })[0];
    if (bar.tipo !== "copy") throw new Error("sin copy");
    return bar;
  };

  it("baja y pone su valor debajo de la barra", () => {
    expect(barGoesDown(negativeCopy())).toBe(true);
    expect(tradingBarLabel(negativeCopy())).toEqual({ texto: "−120", valor: -120, lado: "abajo" });
  });

  it("sube con el copy positivo", () => {
    expect(barGoesDown({ tipo: "copy", valor: 200 })).toBe(false);
  });
});

describe("tradingBarLabel compacto", () => {
  it("abrevia los miles del valor", () => {
    const bar: TradingBar = { paso: "Resultado", valor: -5281, base: 0, positivo: 0, negativo: -5281, tipo: "total" };
    expect(tradingBarLabel(bar, true)).toEqual({ texto: "−5,3k", valor: -5281, lado: "abajo" });
  });
});

describe("tradingShortStepLabel", () => {
  it("da una palabra por paso del puente", () => {
    const labels = tradingBars(TRADING).map(({ paso }) => tradingShortStepLabel(paso));
    expect(labels).toEqual(["Copy", "Ganados", "Perdidos", "Liquidados", "Comisiones", "Funding", "Regalos", "Resultado"]);
    expect(tradingShortStepLabel("9 trades ganados")).toBe("Ganados");
  });
});

describe("tradingBarsDomain", () => {
  it("agrega aire arriba y abajo", () => {
    const { min, max } = tradingBarsDomain(tradingBars(TRADING));
    expect(min).toBeLessThan(-75);
    expect(max).toBeGreaterThan(250);
  });
});
