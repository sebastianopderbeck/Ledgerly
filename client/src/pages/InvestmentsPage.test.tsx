import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CashFlowMonthDTO, InvestmentsDTO } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { BINANCE, BONOS, bridge, classBridge } from "../testing/investmentFixtures.js";
import { InvestmentsPage } from "./InvestmentsPage.js";

vi.mock("../components/charts/InvestmentBridgeChart.js", async () => {
  const { createElement } = await import("react");
  return {
    InvestmentBridgeChart: ({ steps }: { steps: { paso: string }[] }) =>
      createElement("ul", { "aria-label": "pasos del puente" }, steps.map(({ paso }) => createElement("li", { key: paso }, paso))),
  };
});

interface StubReply {
  status: number;
  body?: unknown;
}

const TODAY = "2026-12-01";
const NO_MEP = "No hay cotización del dólar MEP. Actualizá los datos con el botón de la barra superior.";

const INVESTMENTS: InvestmentsDTO = {
  desde: "2026-01-01", hasta: TODAY, mep: { fecha: "2026-11-30", valor: 1500 },
  total: bridge(),
  clases: [classBridge("bonos", ["a-bonos"]), classBridge("cripto", ["a-bin"])],
  activos: [BONOS, BINANCE],
};

const MONTH: CashFlowMonthDTO = {
  mes: "2026-06", estado: "completo", ingreso: 3_000, conSac: false, tarjetas: 1_000, hipoteca: 600, auto: 200,
  servicios: 100, suscripciones: 100, egresos: 2_000, margen: 1_000, tasaAhorro: 0.33, faltantes: [], estimados: [],
};

let investmentsReply: StubReply;
let tradingFlowsReply: StubReply;

const respond = ({ status, body }: StubReply): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const replyFor = (url: string): StubReply => {
  if (url.startsWith("/api/net-worth/investments")) return investmentsReply;
  if (url === "/api/cash-flow") return { status: 200, body: { mesActual: "2026-12", meses: [MONTH] } };
  if (url === "/api/trading/flows") return tradingFlowsReply;
  if (url === "/api/inflation") return { status: 200, body: [{ periodo: "2026-06", variacionMensual: 2 }] };
  return { status: 404, body: { error: "No encontrado" } };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  investmentsReply = { status: 200, body: INVESTMENTS };
  tradingFlowsReply = { status: 200, body: { porMes: [] } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) =>
    respond(init?.method && init.method !== "GET" ? { status: 201, body: BONOS } : replyFor(url))));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const investmentRequests = () => vi.mocked(fetch).mock.calls
  .map(([url]) => String(url))
  .filter((url) => url.startsWith("/api/net-worth/investments"));

const renderPage = (route = "/inversiones?year=2026") => renderWithProviders(<InvestmentsPage />, { route });

const BUTTONS = ["Anotar aporte", "Anotar valor", "Agregar inversión"];

describe("InvestmentsPage", () => {
  it("muestra el puente, el flujo, la tabla por clase y la nota del MEP", async () => {
    renderPage();
    expect(await screen.findByText("Tenés hoy")).toBeInTheDocument();
    expect(screen.getByText(/Con cuánto empezaste, cuánto pusiste y cuánto rindió/)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "pasos del puente" })).toHaveTextContent("Rendimiento");
    expect(screen.getByText("De dónde salió la plata para invertir")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Cripto")).toBeInTheDocument();
    expect(screen.getByText(/Valuado con dólar MEP/)).toHaveTextContent("al 2026-11-30");
  });

  it("suma al flujo lo que volvió del trading", async () => {
    tradingFlowsReply = { status: 200, body: { porMes: [{ mes: "2026-06", ars: -700_000 }] } };
    renderPage();
    expect(await screen.findByText("Volvió del trading")).toBeInTheDocument();
    expect(screen.getByText("A la cartera")).toBeInTheDocument();
  });

  it("pide el período del año elegido o todo hasta hoy", async () => {
    renderPage();
    await screen.findByText("Tenés hoy");
    expect(investmentRequests()).toContain(`/api/net-worth/investments?desde=2026-01-01&hasta=${TODAY}`);
    cleanup();
    vi.mocked(fetch).mockClear();
    renderPage("/inversiones?year=all");
    await screen.findByText("Tenés hoy");
    expect(investmentRequests()).toContain(`/api/net-worth/investments?hasta=${TODAY}`);
  });

  it("sin inversiones invita a agregar una con el tipo ya elegido", async () => {
    investmentsReply = { status: 204 };
    renderPage();
    expect(await screen.findByText(/Anotá con cuánto empezaste el año en cada tipo/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anotar aporte" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Anotar valor" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Agregar inversión" }));
    const sheet = screen.getByRole("dialog", { name: "Nuevo activo" });
    expect(within(sheet).getByRole("combobox", { name: "Tipo" })).toHaveTextContent("Inversiones");
  });

  it("un período sin valores lo dice y deja cargar", async () => {
    investmentsReply = { status: 200, body: { ...INVESTMENTS, clases: [] } };
    renderPage();
    expect(await screen.findByText("No hay valores anotados en este período.")).toBeInTheDocument();
    BUTTONS.forEach((name) => expect(screen.getByRole("button", { name })).toBeInTheDocument());
  });

  it("con 503 muestra el mensaje del server y conserva los botones", async () => {
    investmentsReply = { status: 503, body: { error: NO_MEP } };
    renderPage();
    expect(await screen.findByText(NO_MEP)).toBeInTheDocument();
    BUTTONS.forEach((name) => expect(screen.getByRole("button", { name })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Filtros/ })).toBeInTheDocument();
  });

  it("abre las hojas de carga y el editor de una inversión", async () => {
    renderPage();
    await screen.findByText("Tenés hoy");
    await userEvent.click(screen.getByRole("button", { name: "Anotar aporte" }));
    expect(screen.getByRole("dialog", { name: "Anotar aporte o retiro" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Anotar aporte o retiro" })).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "editar Binance" }));
    expect(screen.getByRole("dialog", { name: "Editar activo" })).toBeInTheDocument();
  });

  const GGAL_PENDING = {
    ...BINANCE, id: "a-ggal", nombre: "GGAL", clase: "acciones" as const, moneda: "ARS" as const,
    instrumento: { ticker: "GGAL", fuente: "acciones" as const, desde: "2026-06-10", cantidadInicial: 10, ultimoPrecio: null, pendiente: true },
  };

  it("si el aporte vuelve pendiente, la página avisa", async () => {
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.includes("/price")) return respond({ status: 200, body: { fecha: TODAY, precio: 4625, unidad: 1 } });
      if (init?.method === "POST") return respond({ status: 201, body: GGAL_PENDING });
      return respond(replyFor(path));
    });
    investmentsReply = {
      status: 200, body: { ...INVESTMENTS, activos: [{ ...GGAL_PENDING, instrumento: { ...GGAL_PENDING.instrumento, pendiente: false } }] },
    };
    renderPage();
    await screen.findByText("Tenés hoy");
    await userEvent.click(screen.getByRole("button", { name: "Anotar aporte" }));
    const sheet = screen.getByRole("dialog", { name: "Anotar aporte o retiro" });
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Monto en pesos" }), "500.000");
    await within(sheet).findByDisplayValue("108");
    await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Se guardó; el precio se actualiza cuando la fuente responda")).toBeInTheDocument();
  });

  it("Anotar valor se deshabilita si todas las inversiones tienen instrumento", async () => {
    investmentsReply = { status: 200, body: { ...INVESTMENTS, activos: [GGAL_PENDING] } };
    renderPage();
    await screen.findByText("Tenés hoy");
    expect(screen.getByRole("button", { name: "Anotar valor" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Anotar aporte" })).toBeEnabled();
    expect(screen.getByText("El valor de las inversiones con instrumento se calcula solo")).toBeInTheDocument();
  });

  it("con alguna inversión a mano Anotar valor sigue habilitado y no muestra el texto", async () => {
    renderPage();
    await screen.findByText("Tenés hoy");
    expect(screen.getByRole("button", { name: "Anotar valor" })).toBeEnabled();
    expect(screen.queryByText("El valor de las inversiones con instrumento se calcula solo")).not.toBeInTheDocument();
  });
});
