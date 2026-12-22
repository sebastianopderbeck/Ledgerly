import { describe, it, expect, vi, afterEach } from "vitest";
import {
  PriceSourceError,
  baseTickers,
  createInstrumentOptionsCache,
  fetchBymaQuotes,
  fetchCryptoChange24h,
  fetchInstrumentHistory,
  fetchInstrumentOptions,
  fetchLivePrices,
} from "./instrumentPrices.js";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const kline = (openTime: number, close: string) => [openTime, "1", "2", "0.5", close, "10", openTime + 86_399_999];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("fetchInstrumentHistory", () => {
  it("trae el historial de una acción de data912", async () => {
    const fetchMock = vi.fn(async () => jsonResponse([{ date: "2026-12-03", c: 4625, o: 1 }]));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchInstrumentHistory("acciones", "GGAL", "2026-01-01")).toEqual([{ fecha: "2026-12-03", cierre: 4625 }]);
    expect(fetchMock).toHaveBeenCalledWith("https://data912.com/historical/stocks/GGAL");
  });

  it("un ticker desconocido es historial vacío aunque responda 200", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ Error: "Nahh no tengo ese ticker loko" })));
    expect(await fetchInstrumentHistory("acciones", "ZZZZ", "2026-01-01")).toEqual([]);
  });

  it("la red caída lanza PriceSourceError", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    await expect(fetchInstrumentHistory("bonos", "AL30", "2026-01-01")).rejects.toBeInstanceOf(PriceSourceError);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 500)));
    await expect(fetchInstrumentHistory("bonos", "AL30", "2026-01-01")).rejects.toBeInstanceOf(PriceSourceError);
  });

  it("pagina las velas de Binance", async () => {
    const day = 86_400_000;
    const start = Date.UTC(2026, 0, 1) - 7 * day;
    const firstPage = Array.from({ length: 1000 }, (_, i) => kline(start + i * day, "100"));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(firstPage))
      .mockResolvedValueOnce(jsonResponse([kline(start + 1000 * day, "101.5")]));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchInstrumentHistory("cripto", "BTC", "2026-01-01");
    expect(result).toHaveLength(1001);
    expect(result[1000]).toEqual({ fecha: new Date(start + 1000 * day).toISOString().slice(0, 10), cierre: 101.5 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = String(fetchMock.mock.calls[0][0]);
    expect(firstUrl).toContain("symbol=BTCUSDT&interval=1d");
    expect(firstUrl).toContain(`startTime=${start}`);
    expect(String(fetchMock.mock.calls[1][0])).toContain(`startTime=${start + 1000 * day}`);
  });

  it("un símbolo inválido de Binance es historial vacío", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ code: -1121, msg: "Invalid symbol." }, 400)));
    expect(await fetchInstrumentHistory("cripto", "NOPE", "2026-01-01")).toEqual([]);
  });
});

describe("fuentes con datos inválidos", () => {
  it("un cuerpo de Binance que no es una lista lanza PriceSourceError", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ unexpected: true })));
    await expect(fetchInstrumentHistory("cripto", "BTC", "2026-01-01")).rejects.toBeInstanceOf(PriceSourceError);
  });

  it("descarta cierres no finitos o menores o iguales a cero", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([
      { date: "2026-12-01", c: 0 }, { date: "2026-12-02", c: null }, { date: "2026-12-03", c: 10 },
    ])));
    expect(await fetchInstrumentHistory("acciones", "GGAL", "2026-01-01")).toEqual([{ fecha: "2026-12-03", cierre: 10 }]);
    const day = 86_400_000;
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([kline(0, "0.00000000"), kline(day, "abc"), kline(2 * day, "5")])));
    expect(await fetchInstrumentHistory("cripto", "BTC", "1970-01-10")).toEqual([{ fecha: "1970-01-03", cierre: 5 }]);
  });
});

describe("fetchLivePrices", () => {
  it("toma el último precio positivo de BYMA", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([{ symbol: "GGAL", c: 4625 }, { symbol: "ALUA", c: 0 }])));
    expect(await fetchLivePrices("acciones")).toEqual(new Map([["GGAL", 4625]]));
  });

  it("toma las bases de los pares USDT en cripto", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([
      { symbol: "ETHBTC", price: "0.03" },
      { symbol: "BTCUSDT", price: "49610.00" },
    ])));
    expect(await fetchLivePrices("cripto")).toEqual(new Map([["BTC", 49610]]));
  });

  it("ignora los precios en vivo de cripto en cero o inválidos", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([
      { symbol: "BTCUSDT", price: "0.00000000" },
      { symbol: "ETHUSDT", price: "abc" },
      { symbol: "SOLUSDT", price: "150.5" },
    ])));
    expect(await fetchLivePrices("cripto")).toEqual(new Map([["SOL", 150.5]]));
  });

  it("lanza PriceSourceError si la fuente falla", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 503)));
    await expect(fetchLivePrices("cripto")).rejects.toBeInstanceOf(PriceSourceError);
  });
});

describe("fetchBymaQuotes", () => {
  const AT = new Date("2026-12-22T21:05:00Z");
  const body = [{ symbol: "GGAL", c: 4625, v: 10 }, { symbol: "YPFD", c: 50, v: 0 }, { symbol: "PAMP", c: 30 }, { symbol: "X", c: 0 }];

  it("dice qué operó hoy y descarta precios inválidos", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(body));
    vi.stubGlobal("fetch", fetchMock);
    const { tomado, cotizaciones } = await fetchBymaQuotes("acciones", AT);
    expect(fetchMock).toHaveBeenCalledWith("https://data912.com/live/arg_stocks");
    expect(tomado).toEqual(AT);
    expect(cotizaciones).toEqual(new Map([
      ["GGAL", { precio: 4625, operado: true }], ["YPFD", { precio: 50, operado: false }], ["PAMP", { precio: 30, operado: false }],
    ]));
  });

  it("descuenta el tiempo que la respuesta pasó en caché", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { headers: { age: "1500" } })));
    expect((await fetchBymaQuotes("acciones", AT)).tomado).toEqual(new Date("2026-12-22T20:40:00Z"));
  });

  it("una respuesta inválida lanza PriceSourceError", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 500)));
    await expect(fetchBymaQuotes("bonos", AT)).rejects.toBeInstanceOf(PriceSourceError);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ Error: "x" })));
    await expect(fetchBymaQuotes("bonos", AT)).rejects.toBeInstanceOf(PriceSourceError);
  });
});

describe("fetchCryptoChange24h", () => {
  it("da el cambio de las últimas 24 horas como proporción", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ symbol: "BTCUSDT", priceChangePercent: "-2.500" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchCryptoChange24h("BTC")).toBe(-0.025);
    expect(fetchMock).toHaveBeenCalledWith("https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT");
  });

  it("sin dato devuelve null y con la fuente caída lanza PriceSourceError", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({})));
    expect(await fetchCryptoChange24h("BTC")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 500)));
    await expect(fetchCryptoChange24h("BTC")).rejects.toBeInstanceOf(PriceSourceError);
  });
});

describe("baseTickers", () => {
  it("saca las variantes en otra moneda", () => {
    expect(baseTickers(["AL30", "AL30D", "AL30C", "YPFD", "YPFDD", "AMD"])).toEqual(["AL30", "AMD", "YPFD"]);
  });
});

const stubOptionLists = () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("arg_stocks")) return jsonResponse([{ symbol: "GGAL", c: 10 }]);
    if (url.endsWith("arg_cedears")) return jsonResponse([{ symbol: "AAPL", c: 10 }]);
    return jsonResponse([]);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("fetchInstrumentOptions", () => {
  it("las opciones de acciones juntan acciones y CEDEARs", async () => {
    stubOptionLists();
    expect(await fetchInstrumentOptions("acciones")).toEqual([
      { ticker: "AAPL", fuente: "cedears" },
      { ticker: "GGAL", fuente: "acciones" },
    ]);
  });

  it("las opciones de cripto son las bases USDT ordenadas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([
      { symbol: "ETHUSDT", price: "1" },
      { symbol: "ETHBTC", price: "1" },
      { symbol: "BTCUSDT", price: "1" },
    ])));
    expect(await fetchInstrumentOptions("cripto")).toEqual([
      { ticker: "BTC", fuente: "cripto" },
      { ticker: "ETH", fuente: "cripto" },
    ]);
  });
});

describe("createInstrumentOptionsCache", () => {
  it("la caché de opciones dura 10 minutos", async () => {
    const fetchMock = stubOptionLists();
    let now = 0;
    const options = createInstrumentOptionsCache(() => now);
    await options("acciones");
    now = 9 * 60_000;
    await options("acciones");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    now = 11 * 60_000;
    await options("acciones");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
