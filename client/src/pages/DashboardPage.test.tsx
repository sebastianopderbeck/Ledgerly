import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { DashboardPage } from "./DashboardPage.js";

function route(url: string) {
  if (url.includes("/inflation")) return [];
  if (url.includes("/statements")) return [
    {
      id: "i1", issuer: "icbc", cardLabel: "ICBC", last4: "1234",
      closingDate: "2026-07-07", dueDate: "2026-07-20",
      totals: {
        totalConsumos: { ars: 0, usd: 0 },
        saldoActual: { ars: 700000, usd: 0 },
        pagoMinimo: { ars: 120000, usd: 0 },
        saldoAnterior: { ars: 0, usd: 0 },
      },
      sourceFileName: "i.pdf", needsReview: false, reconciliation: { ok: true, entries: [] },
      transactionCount: 0, uploadedAt: "2026-07-01T00:00:00.000Z",
    },
  ];
  if (url.includes("/fx/oficial")) return { date: "2026-07-20", rate: 1000, source: "oficial" };
  if (url.includes("/stats/monthly-usd")) return [{ month: "2026-05", totalArs: 2000, rate: 1000, totalUsd: 2 }];
  if (url.includes("/stats/summary")) return { currency: "ARS", totalPurchases: 2000, transactionCount: 2, statementCount: 1, futureInstallmentTotal: 3000 };
  if (url.includes("/stats/last-statement/by-category")) return [{ category: "Restaurantes", total: 900, count: 2 }];
  if (url.includes("/stats/by-category")) return [{ category: "Compras", total: 1500, count: 1 }];
  if (url.includes("/stats/paid-monthly")) return [{ month: "2026-05", total: 700000, count: 1 }];
  if (url.includes("/stats/monthly")) return [{ month: "2026-05", total: 2000, count: 2 }];
  if (url.includes("/stats/future-installments/detail")) return [];
  if (url.includes("/stats/future-installments")) return [{ month: "2026-06", total: 1500 }];
  if (url.includes("/stats/top-merchants")) return [{ merchant: "MERCADOLIBRE", total: 1500, count: 1 }];
  return {};
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    new Response(JSON.stringify(route(url)), { status: 200, headers: { "Content-Type": "application/json" } })));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const urlOf = (path: string) => vi.mocked(fetch).mock.calls.map((call) => String(call[0])).find((url) => url.includes(path));
const thisYear = String(new Date().getFullYear());

describe("DashboardPage", () => {
  it("muestra KPIs con el total gastado", async () => {
    renderWithProviders(<DashboardPage />, { route: "/" });
    await waitFor(() => expect(screen.getByText(/total gastado/i)).toBeInTheDocument());
    expect(screen.getByText("Gasto por categoría")).toBeInTheDocument();
    expect(screen.getByText("Gasto por categoría (último resumen)")).toBeInTheDocument();
    expect(screen.getByText("Gasto real (pesos de hoy)")).toBeInTheDocument();
    expect(await screen.findByText("A pagar al cierre")).toBeInTheDocument();
    expect(await screen.findByText("A pagar por mes en USD (al oficial)")).toBeInTheDocument();
    expect(screen.getAllByText((text) => text.includes("≈")).length).toBeGreaterThan(0);
  });

  it("la evolución mensual muestra lo pagado por mes de vencimiento con los filtros elegidos", async () => {
    renderWithProviders(<DashboardPage />, { route: "/?year=2025&year=2026" });
    expect(await screen.findByText("Lo que pagaste de las tarjetas, según el mes en que vence cada resumen.")).toBeInTheDocument();
    expect(await screen.findByText("Los mismos meses que la evolución mensual: los pesos al oficial del mes más lo que pagaste en dólares.")).toBeInTheDocument();
    expect(urlOf("/stats/paid-monthly")).toContain("currency=ARS");
    expect(urlOf("/stats/paid-monthly")).toContain("year=2025&year=2026");
  });

  it("por defecto pide las estadísticas del año actual", async () => {
    renderWithProviders(<DashboardPage />, { route: "/" });
    await waitFor(() => expect(urlOf("/stats/summary")).toBeDefined());
    expect(urlOf("/stats/summary")).toContain(`year=${thisYear}`);
    expect(urlOf("/stats/by-category")).toContain(`year=${thisYear}`);
  });

  it("la deuda en cuotas aclara en qué años vence", async () => {
    renderWithProviders(<DashboardPage />, { route: "/?year=2025&year=2026" });
    expect(await screen.findByText("vence en 2025 y 2026")).toBeInTheDocument();
  });

  it("con year=all no manda year", async () => {
    renderWithProviders(<DashboardPage />, { route: "/?year=all" });
    await waitFor(() => expect(urlOf("/stats/summary")).toBeDefined());
    expect(urlOf("/stats/summary")).not.toContain("year=");
  });

  it("manda varios años como params repetidos", async () => {
    renderWithProviders(<DashboardPage />, { route: "/?year=2025&year=2026" });
    await waitFor(() => expect(urlOf("/stats/monthly-usd")).toBeDefined());
    expect(urlOf("/stats/monthly-usd")).toContain("year=2025&year=2026");
  });

  it("el gasto real pide el detalle de cuotas sin year", async () => {
    renderWithProviders(<DashboardPage />, { route: "/?year=2025&year=2026" });
    await waitFor(() => expect(urlOf("/stats/future-installments/detail")).toBeDefined());
    expect(urlOf("/stats/future-installments/detail")).not.toContain("year=");
  });
});
