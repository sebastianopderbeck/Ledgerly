import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TradeDTO, TradingDTO } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { emulateDesktop, emulateMobile } from "../testing/viewport.js";
import { TRADING } from "../testing/tradingFixtures.js";
import { TradingPage } from "./TradingPage.js";

vi.mock("../components/charts/TradingBridgeChart.js", async () => {
  const { createElement } = await import("react");
  return {
    TradingBridgeChart: ({ bars }: { bars: { paso: string }[] }) =>
      createElement("ul", { "aria-label": "pasos del puente" }, bars.map(({ paso }) => createElement("li", { key: paso }, paso))),
  };
});

interface StubReply {
  status: number;
  body?: unknown;
}

const TODAY = "2026-12-01";

let tradingReply: StubReply;

const respond = ({ status, body }: StubReply): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const tradeAt = (index: number): TradeDTO => ({
  id: `trade-${index}`,
  fecha: `2026-06-${String(index + 1).padStart(2, "0")}`,
  moneda: "BTC",
  lado: "long",
  estado: "ganado",
  resultado: 10,
});

const manyTrades = (count: number): TradingDTO => ({
  ...TRADING,
  trades: { ...TRADING.trades, total: count, lista: Array.from({ length: count }, (_, index) => tradeAt(index)) },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  tradingReply = { status: 200, body: TRADING };
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    respond(url.startsWith("/api/trading") ? tradingReply : { status: 404, body: { error: "No encontrado" } })));
});

afterEach(() => {
  cleanup();
  emulateDesktop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tradingRequests = () => vi.mocked(fetch).mock.calls
  .map(([url]) => String(url))
  .filter((url) => url.startsWith("/api/trading"));

const renderPage = (route = "/trading?year=2026") => renderWithProviders(<TradingPage />, { route });

describe("TradingPage", () => {
  it("muestra el veredicto, los indicadores, el puente, el aviso, las tablas y las notas", async () => {
    renderPage();
    expect(await screen.findByText("En 2026 el trading te sacó")).toBeInTheDocument();
    expect(screen.getByText("65 USDT")).toBeInTheDocument();
    expect(screen.getByText(/Pusiste 1\.500 · Sacaste 1\.435 · Queda 0 en el exchange/)).toBeInTheDocument();
    expect(screen.getAllByText("Trades").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText("3")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("1 de 3")).toBeInTheDocument());
    expect(screen.getByText("Ganancia promedio")).toBeInTheDocument();
    expect(screen.getByText("Pérdida promedio")).toBeInTheDocument();
    const steps = screen.getByRole("list", { name: "pasos del puente" });
    expect(steps).toHaveTextContent("Copy trading (sin detalle)");
    expect(steps).toHaveTextContent("Resultado");
    expect(screen.getByText(/Ganaste 1 de 3 trades/)).toBeInTheDocument();
    const [byCoin, trades] = screen.getAllByRole("table");
    expect(within(byCoin).getAllByRole("row")[1]).toHaveTextContent("SOL");
    ["Ganado", "Perdido", "Liquidado"].forEach((label) => expect(within(trades).getByText(label)).toBeInTheDocument());
    expect(screen.getByText(/El copy trading suma en el resultado pero no aparece acá/)).toBeInTheDocument();
    expect(screen.getByText(/Montos en USDT\./)).toBeInTheDocument();
  });

  it("pide el período del año elegido o todo hasta hoy", async () => {
    renderPage();
    await screen.findByText("En 2026 el trading te sacó");
    expect(tradingRequests()).toContain(`/api/trading?desde=2026-01-01&hasta=${TODAY}`);
    cleanup();
    vi.mocked(fetch).mockClear();
    renderPage("/trading?year=all");
    await screen.findByText("En total el trading te sacó");
    expect(tradingRequests()).toContain(`/api/trading?hasta=${TODAY}`);
  });

  it("sin movimientos importados invita a ir a Importar", async () => {
    tradingReply = { status: 204 };
    renderPage();
    expect(await screen.findByText(/Todavía no importaste movimientos de trading/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Importar" })).toHaveAttribute("href", "/import");
  });

  it("un período sin filas lo dice y deja cambiar el filtro", async () => {
    tradingReply = { status: 200, body: { ...TRADING, movimientos: 0 } };
    renderPage();
    expect(await screen.findByText("Sin movimientos de trading en 2026.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Año" })).toBeInTheDocument();
  });

  it("muestra los 8 trades más nuevos y el resto con Ver los N trades", async () => {
    tradingReply = { status: 200, body: manyTrades(10) };
    renderPage();
    await screen.findByText("En 2026 el trading te sacó");
    const trades = screen.getAllByRole("table")[1];
    expect(within(trades).getAllByRole("row")).toHaveLength(9);
    await userEvent.click(screen.getByRole("button", { name: "Ver los 10 trades" }));
    expect(within(screen.getAllByRole("table")[1]).getAllByRole("row")).toHaveLength(11);
    expect(screen.queryByRole("button", { name: "Ver los 10 trades" })).not.toBeInTheDocument();
  });

  it("agrega los movimientos desconocidos a la nota al pie", async () => {
    tradingReply = { status: 200, body: { ...TRADING, avisos: { desconocidos: 2 } } };
    renderPage();
    expect(await screen.findByText(/Hay 2 movimientos que no reconozco; su monto quedó dentro del copy trading\./)).toBeInTheDocument();
  });

  it("en el celular la tabla por moneda y la lista pasan a tarjetas", async () => {
    emulateMobile();
    renderPage();
    await screen.findByText("En 2026 el trading te sacó");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "SOL" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "SOL long" })).toBeInTheDocument();
  });
});
